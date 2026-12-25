import { create } from 'zustand';
import type { ApiKeys, Chat, CustomModel, Folder, McpServer, ModelParams, PluginKey, PluginState, ProviderId, SavedPrompt, Settings, Skill } from '../types';
import { uid } from '../types';
import { BUILT_IN_SKILLS } from '../core/skills/skills';
import { kvGet, kvSet, kvClear } from '../core/storage/db';
import { encryptText, decryptText, type EncryptedBlob } from '../core/crypto/vault';
import { buildSnapshot, parseSnapshot } from '../core/share/snapshot';
import { PROVIDERS, PROVIDER_ORDER, FREE_ROUTER_MODEL, looksLikeApiKey, isValidModelId, sanitizeModelId, API_KEY_AS_MODEL_MESSAGE, fetchLiveModelsForProvider, bestLiveModel, type ModelInfo } from '../core/providers/providers';

export interface Toast { id: string; text: string }

interface Persisted {
  chats: Chat[];
  folders: Folder[];
  customSkills: Skill[];
  enabledSkillIds: string[];
  activeSkillId: string | null;
  prompts: SavedPrompt[];
  plugins: PluginState;
  settings: Settings;
  plainKeys?: ApiKeys; // only when no vault passphrase is set (warned in UI)
  encryptedKeys?: EncryptedBlob | null;
}

interface State extends Persisted {
  loaded: boolean;
  activeChatId: string | null;
  apiKeys: ApiKeys;
  vaultPassphrase: string | null; // session only, never persisted
  vaultLocked: boolean;
  theme: 'light' | 'dark';
  sidebarOpen: boolean;
  rightPanel: { kind: 'artifact'; html: string; title: string } | { kind: 'pii' } | null;
  proOpen: boolean;
  shareOpen: boolean;
  setShareOpen: (v: boolean) => void;
  toasts: Toast[];
  lastPii: { token: string; original: string }[];
  liveModels: import('../core/providers/providers').LiveModel[];
  setLiveModels: (m: import('../core/providers/providers').LiveModel[]) => void;
  /** Live-discovered chat models per provider (cached in localStorage). */
  discoveredModels: Partial<Record<ProviderId, ModelInfo[]>>;
  refreshLiveModels: (provider: ProviderId, opts?: {
    preferredModel?: string; select?: boolean; silent?: boolean;
  }) => Promise<ModelInfo[]>;

  load: () => Promise<void>;
  toast: (text: string) => void;
  setTheme: (t: 'light' | 'dark') => void;
  setSidebarOpen: (v: boolean) => void;
  setRightPanel: (p: State['rightPanel']) => void;
  setProOpen: (v: boolean) => void;
  setLastPii: (rows: { token: string; original: string }[]) => void;

  newChat: (folderId?: string | null) => string;
  setActiveChat: (id: string | null) => void;
  updateChat: (id: string, patch: Partial<Chat>) => void;
  deleteChat: (id: string) => void;
  addFolder: (name: string, instructions: string) => void;
  deleteFolder: (id: string) => void;
  addPrompt: (title: string, body: string, extra?: { description?: string; tags?: string[]; favorite?: boolean }) => void;
  updatePrompt: (id: string, patch: Partial<SavedPrompt>) => void;
  deletePrompt: (id: string) => void;
  toggleSkill: (id: string) => void;
  setActiveSkill: (id: string | null) => void;
  addCustomSkill: (skill: Skill) => void;
  deleteCustomSkill: (id: string) => void;
  setPlugin: (key: keyof PluginState, value: boolean) => void;
  installPlugin: (key: PluginKey) => void;
  uninstallPlugin: (key: PluginKey) => void;
  toggleModelEnabled: (key: string) => void;
  setModelParams: (key: string, params: ModelParams) => void;
  addCustomModel: (m: CustomModel) => void;
  removeCustomModel: (provider: ProviderId, id: string) => void;
  addMcpServer: (m: Omit<McpServer, 'id'>) => void;
  updateMcpServer: (id: string, patch: Partial<McpServer>) => void;
  removeMcpServer: (id: string) => void;
  setSettings: (patch: Partial<Settings>) => void;
  setApiKey: (provider: keyof ApiKeys, key: string, opts?: { discover?: 'now' | 'debounced' | 'never'; preferredModel?: string }) => Promise<void>;
  setVaultPassphrase: (pass: string) => Promise<void>;
  unlockVault: (pass: string) => Promise<boolean>;
  lockVault: () => void;
  exportBackup: (passphrase?: string) => Promise<string>;
  importBackup: (text: string, passphrase?: string) => Promise<void>;
  clearAll: () => Promise<void>;
  exportSnapshot: (scope: 'chat' | 'folder', password: string, stripPii: boolean) => Promise<string>;
  importSnapshot: (text: string, password: string) => Promise<number>;
}

const defaultSettings: Settings = {
  provider: 'openrouter',
  model: FREE_ROUTER_MODEL,
  customBaseUrl: 'http://localhost:11434/v1',
  demoMode: false,
  currency: 'EUR',
  stream: true,
  customPiiTerms: '',
  customModels: {},
  temperature: 0.7,
  topP: 1,
  maxTokens: 4096,
  systemPrompt: '',
  modelParams: {},
  disabledModels: [],
  customModelList: [],
  installedPlugins: [],
  mcpServers: [],
  density: 'comfortable',
  optimizerPrompt: '',
};

const defaultPlugins: PluginState = {
  piiShield: false,
  docReader: false,
  artifacts: false,
  githubReader: false,
  promptOptimizer: false,
  mermaid: false,
  chatExport: false,
  structuredOutput: false,
};

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSave(get: () => State) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const s = get();
    const data: Persisted = {
      chats: s.chats, folders: s.folders, customSkills: s.customSkills,
      enabledSkillIds: s.enabledSkillIds, activeSkillId: s.activeSkillId,
      prompts: s.prompts, plugins: s.plugins, settings: s.settings,
      plainKeys: s.encryptedKeys ? undefined : s.apiKeys,
      encryptedKeys: s.encryptedKeys ?? null,
    };
    void kvSet('state-v1', data);
  }, 250);
}

/** Default chat model for a provider (Gemini -> gemini-3.5-flash-lite, OpenRouter -> openrouter/free). */
export function defaultModelFor(provider: ProviderId): string {
  return PROVIDERS[provider].models[0]?.id ?? '';
}

/**
 * When a key is connected while the selected provider has none, switch the
 * active chat provider/model to the newly connected one and leave Demo Mode.
 * Returns the settings patch, or null when no switch is needed.
 */
export function autoSwitchPatch(
  settings: Settings, apiKeys: ApiKeys, connected: ProviderId,
): Partial<Settings> | null {
  if (settings.provider === connected) {
    return settings.demoMode ? { demoMode: false } : null;
  }
  const currentHasKey = settings.provider === 'custom' || Boolean(apiKeys[settings.provider]?.trim());
  if (currentHasKey) return null;
  return { provider: connected, model: defaultModelFor(connected), demoMode: false };
}

export const LIVE_MODELS_CACHE_KEY = 'vaultmind-live-models-v1';

function loadDiscoveredCache(): Partial<Record<ProviderId, ModelInfo[]>> {
  try {
    const raw = localStorage.getItem(LIVE_MODELS_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) as Partial<Record<ProviderId, ModelInfo[]>> : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
}

function saveDiscoveredCache(map: Partial<Record<ProviderId, ModelInfo[]>>) {
  try { localStorage.setItem(LIVE_MODELS_CACHE_KEY, JSON.stringify(map)); } catch { /* storage full/blocked */ }
}

// Debounced discovery timers (key inputs fire on every keystroke) and
// in-flight fetches, so one paste = one /models call.
const discoverTimers = new Map<ProviderId, ReturnType<typeof setTimeout>>();
const discoverInFlight = new Map<ProviderId, Promise<ModelInfo[]>>();

export const useStore = create<State>((set, get) => {
  const mutate = (patch: Partial<State>) => {
    set(patch);
    scheduleSave(get);
  };

  return {
    loaded: false,
    chats: [], folders: [], customSkills: [], enabledSkillIds: [],
    activeSkillId: null, prompts: [], plugins: defaultPlugins, settings: defaultSettings,
    plainKeys: undefined, encryptedKeys: null,
    activeChatId: null, apiKeys: {}, vaultPassphrase: null, vaultLocked: false,
    liveModels: [], setLiveModels: (m) => set({ liveModels: m }), discoveredModels: {},
    theme: typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light',
    sidebarOpen: false, rightPanel: null, proOpen: false, shareOpen: false, setShareOpen: (v) => set({ shareOpen: v }), toasts: [], lastPii: [],

    load: async () => {
      set({ discoveredModels: loadDiscoveredCache() });
      const saved = await kvGet<Persisted>('state-v1');
      // Clean defaults v2: zero pre-installed plugins/MCPs/skills.
      // One-time migration for every browser (fresh or existing): clear any
      // previously seeded installed arrays to [] so the hub starts 0/0/0.
      // Store items stay available for explicit one-click install.
      let cleanReset = false;
      try {
        if (!localStorage.getItem('vaultmind_clean_defaults_v2')) {
          cleanReset = true;
          localStorage.setItem('vaultmind_clean_defaults_v2', '1');
          localStorage.setItem('vaultmind_v15_clean_defaults', '1');
        }
      } catch { /* storage unavailable: defaults are already 0/0/0 */ }
      if (saved) {
        // Sanitize stored model IDs: an API key pasted into Custom Model ID
        // (sk-…, AIza…, AQ.…) must never survive as the selected model.
        const savedSettings = { ...defaultSettings, ...(saved.settings ?? {}) };
        savedSettings.model = sanitizeModelId(savedSettings.provider, savedSettings.model ?? '');
        savedSettings.customModels = Object.fromEntries(
          Object.entries(savedSettings.customModels ?? {})
            .filter(([, v]) => typeof v === 'string' && isValidModelId(v)),
        ) as Settings['customModels'];
        savedSettings.customModelList = (savedSettings.customModelList ?? [])
          .filter((m) => isValidModelId(m.id));
        set({
          chats: saved.chats ?? [], folders: saved.folders ?? [],
          customSkills: saved.customSkills ?? [],
          enabledSkillIds: cleanReset ? [] : (saved.enabledSkillIds ?? []),
          activeSkillId: cleanReset ? null : (saved.activeSkillId ?? null),
          prompts: saved.prompts ?? [],
          plugins: cleanReset ? defaultPlugins : { ...defaultPlugins, ...(saved.plugins ?? {}) },
          settings: {
            ...savedSettings,
            // Migration: pre-hub saves had every plugin available; keep the
            // extra three installed if they were switched on.
            installedPlugins: cleanReset ? [] : (saved.settings?.installedPlugins ??
              (Object.keys(saved.plugins ?? {}) as PluginKey[]).filter((k) => saved.plugins?.[k])),
            mcpServers: cleanReset ? [] : (saved.settings?.mcpServers ?? []),
          },
          encryptedKeys: saved.encryptedKeys ?? null,
          apiKeys: saved.encryptedKeys ? {} : (saved.plainKeys ?? {}),
          vaultLocked: Boolean(saved.encryptedKeys),
          activeChatId: saved.chats?.[0]?.id ?? null,
        });
        // Existing session: selected provider has no key but another does —
        // switch to the connected provider so Chat is live immediately.
        const st = get();
        if (!st.settings.demoMode && st.settings.provider !== 'custom'
          && !st.apiKeys[st.settings.provider]?.trim()) {
          const connected = PROVIDER_ORDER.find((x) => st.apiKeys[x]?.trim());
          if (connected) {
            const patch = autoSwitchPatch(st.settings, st.apiKeys, connected);
            if (patch) mutate({ settings: { ...st.settings, ...patch } });
          }
        }
      }
      set({ loaded: true });
      if (cleanReset || saved) scheduleSave(get);
    },

    toast: (text) => {
      const id = uid();
      set((s) => ({ toasts: [...s.toasts, { id, text }] }));
      setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3600);
    },
    setTheme: (t) => {
      document.documentElement.classList.toggle('dark', t === 'dark');
      try { localStorage.setItem('vaultmind-theme', t); } catch { /* ignore */ }
      set({ theme: t });
    },
    setSidebarOpen: (v) => set({ sidebarOpen: v }),
    setRightPanel: (p) => set({ rightPanel: p }),
    setProOpen: (v) => set({ proOpen: v }),
    setLastPii: (rows) => set({ lastPii: rows }),

    newChat: (folderId = null) => {
      const chat: Chat = {
        id: uid(), title: 'New chat', folderId, messages: [],
        createdAt: Date.now(), updatedAt: Date.now(),
      };
      mutate({ chats: [chat, ...get().chats], activeChatId: chat.id });
      return chat.id;
    },
    setActiveChat: (id) => set({ activeChatId: id }),
    updateChat: (id, patch) =>
      mutate({ chats: get().chats.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: Date.now() } : c)) }),
    deleteChat: (id) => {
      const chats = get().chats.filter((c) => c.id !== id);
      mutate({ chats, activeChatId: get().activeChatId === id ? (chats[0]?.id ?? null) : get().activeChatId });
    },
    addFolder: (name, instructions) =>
      mutate({ folders: [...get().folders, { id: uid(), name, instructions }] }),
    deleteFolder: (id) =>
      mutate({
        folders: get().folders.filter((f) => f.id !== id),
        chats: get().chats.map((c) => (c.folderId === id ? { ...c, folderId: null } : c)),
      }),
    addPrompt: (title, body, extra) => mutate({ prompts: [...get().prompts, { id: uid(), title, body, ...extra }] }),
    updatePrompt: (id, patch) => mutate({ prompts: get().prompts.map((p) => (p.id === id ? { ...p, ...patch } : p)) }),
    deletePrompt: (id) => mutate({ prompts: get().prompts.filter((p) => p.id !== id) }),
    toggleSkill: (id) => {
      const cur = get().enabledSkillIds;
      mutate({ enabledSkillIds: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
    },
    setActiveSkill: (id) => mutate({ activeSkillId: id }),
    addCustomSkill: (skill) =>
      mutate({ customSkills: [...get().customSkills, skill], enabledSkillIds: [...get().enabledSkillIds, skill.id] }),
    deleteCustomSkill: (id) =>
      mutate({
        customSkills: get().customSkills.filter((s) => s.id !== id),
        activeSkillId: get().activeSkillId === id ? null : get().activeSkillId,
      }),
    setPlugin: (key, value) => mutate({ plugins: { ...get().plugins, [key]: value } }),
    installPlugin: (key) => {
      const s = get();
      mutate({
        settings: { ...s.settings, installedPlugins: [...new Set([...s.settings.installedPlugins, key])] },
        plugins: { ...s.plugins, [key]: true },
      });
    },
    uninstallPlugin: (key) => {
      const s = get();
      mutate({
        settings: { ...s.settings, installedPlugins: s.settings.installedPlugins.filter((k) => k !== key) },
        plugins: { ...s.plugins, [key]: false },
      });
    },
    toggleModelEnabled: (key) => {
      const s = get();
      const off = s.settings.disabledModels.includes(key);
      mutate({ settings: { ...s.settings, disabledModels: off
        ? s.settings.disabledModels.filter((k) => k !== key)
        : [...s.settings.disabledModels, key] } });
    },
    setModelParams: (key, params) => {
      const s = get();
      mutate({ settings: { ...s.settings, modelParams: { ...s.settings.modelParams, [key]: params } } });
    },
    addCustomModel: (m) => {
      if (looksLikeApiKey(m.id)) { get().toast(API_KEY_AS_MODEL_MESSAGE); return; }
      const s = get();
      const list = s.settings.customModelList.filter((x) => !(x.provider === m.provider && x.id === m.id));
      mutate({ settings: { ...s.settings, customModelList: [...list, m],
        disabledModels: s.settings.disabledModels.filter((k) => k !== `${m.provider}:${m.id}`) } });
    },
    removeCustomModel: (provider, id) => {
      const s = get();
      mutate({ settings: { ...s.settings,
        customModelList: s.settings.customModelList.filter((x) => !(x.provider === provider && x.id === id)) } });
    },
    addMcpServer: (m) => {
      const s = get();
      mutate({ settings: { ...s.settings, mcpServers: [...s.settings.mcpServers, { ...m, id: uid() }] } });
    },
    updateMcpServer: (id, patch) => {
      const s = get();
      mutate({ settings: { ...s.settings,
        mcpServers: s.settings.mcpServers.map((x) => (x.id === id ? { ...x, ...patch } : x)) } });
    },
    removeMcpServer: (id) => {
      const s = get();
      mutate({ settings: { ...s.settings, mcpServers: s.settings.mcpServers.filter((x) => x.id !== id) } });
    },
    setSettings: (patch) => {
      const clean = { ...patch };
      if (clean.model !== undefined && looksLikeApiKey(clean.model)) {
        get().toast(API_KEY_AS_MODEL_MESSAGE);
        clean.model = sanitizeModelId(clean.provider ?? get().settings.provider, clean.model);
      }
      if (clean.customModels) {
        clean.customModels = Object.fromEntries(
          Object.entries(clean.customModels).filter(([, v]) => typeof v === 'string' && isValidModelId(v)),
        ) as Settings['customModels'];
      }
      mutate({ settings: { ...get().settings, ...clean } });
    },

    refreshLiveModels: async (provider, opts) => {
      const existing = discoverInFlight.get(provider);
      if (existing) return existing;
      const run = (async (): Promise<ModelInfo[]> => {
        const key = (get().apiKeys[provider] ?? '').trim();
        if (!key && provider !== 'custom' && provider !== 'openrouter') return [];
        try {
          const models = await fetchLiveModelsForProvider(provider, key, get().settings.customBaseUrl);
          if (!models.length) return get().discoveredModels[provider] ?? [];
          const discoveredModels = { ...get().discoveredModels, [provider]: models };
          set({ discoveredModels });
          saveDiscoveredCache(discoveredModels);
          const st = get();
          if (opts?.select && st.settings.provider === provider) {
            const wanted = opts.preferredModel ?? st.settings.model;
            const preferred = models.find((m) => m.id === wanted);
            const chosen = preferred ?? bestLiveModel(provider, models);
            if (chosen && (chosen.id !== st.settings.model || st.settings.demoMode)) {
              mutate({ settings: { ...st.settings, model: chosen.id, demoMode: false } });
              if (!opts.silent) {
                get().toast(`Loaded ${models.length} live ${PROVIDERS[provider].label} models — using ${chosen.label}.`);
              }
            } else if (!opts.silent) {
              get().toast(`Loaded ${models.length} live ${PROVIDERS[provider].label} models.`);
            }
          } else if (!opts?.silent) {
            get().toast(`Loaded ${models.length} live ${PROVIDERS[provider].label} models.`);
          }
          return models;
        } catch (e) {
          if (!opts?.silent) {
            get().toast(e instanceof Error
              ? `Could not load live ${PROVIDERS[provider].label} models: ${e.message.split('\n')[0]}`
              : `Could not load live ${PROVIDERS[provider].label} models.`);
          }
          return get().discoveredModels[provider] ?? [];
        } finally {
          discoverInFlight.delete(provider);
        }
      })();
      discoverInFlight.set(provider, run);
      return run;
    },

    setApiKey: async (provider, key, opts) => {
      const before = get();
      const apiKeys = { ...before.apiKeys, [provider]: key };
      set({ apiKeys });
      // Newly connected key + current provider keyless -> switch chat to it.
      if (key.trim() && !before.apiKeys[provider]?.trim()) {
        const patch = autoSwitchPatch(before.settings, before.apiKeys, provider);
        if (patch) {
          mutate({ settings: { ...before.settings, ...patch } });
          get().toast(`Switched to ${PROVIDERS[provider].label} · ${patch.model}`);
        }
      }
      const pass = get().vaultPassphrase;
      if (pass) {
        const encryptedKeys = await encryptText(JSON.stringify(apiKeys), pass);
        mutate({ encryptedKeys });
      } else {
        scheduleSave(get);
      }
      // TypingMind workflow: connecting a key auto-loads that provider's
      // live models. Explicit connects fetch now; typing in Settings/Models
      // is debounced so a paste triggers one call, not one per keystroke.
      const discover = opts?.discover ?? 'debounced';
      const timer = discoverTimers.get(provider);
      if (timer) clearTimeout(timer);
      if (key.trim() && discover === 'now') {
        await get().refreshLiveModels(provider, {
          preferredModel: opts?.preferredModel,
          select: get().settings.provider === provider,
        });
      } else if (key.trim().length >= 20 && discover === 'debounced') {
        discoverTimers.set(provider, setTimeout(() => {
          void get().refreshLiveModels(provider, {
            preferredModel: opts?.preferredModel,
            select: get().settings.provider === provider,
            silent: true,
          });
        }, 900));
      }
    },
    setVaultPassphrase: async (pass) => {
      const encryptedKeys = await encryptText(JSON.stringify(get().apiKeys), pass);
      set({ vaultPassphrase: pass, vaultLocked: false });
      mutate({ encryptedKeys, plainKeys: undefined });
    },
    unlockVault: async (pass) => {
      const blob = get().encryptedKeys;
      if (!blob) return true;
      try {
        const apiKeys = JSON.parse(await decryptText(blob, pass)) as ApiKeys;
        set({ apiKeys, vaultPassphrase: pass, vaultLocked: false });
        const st = get();
        if (!st.settings.demoMode && st.settings.provider !== 'custom'
          && !apiKeys[st.settings.provider]?.trim()) {
          const connected = PROVIDER_ORDER.find((x) => apiKeys[x]?.trim());
          if (connected) {
            const patch = autoSwitchPatch(st.settings, apiKeys, connected);
            if (patch) mutate({ settings: { ...st.settings, ...patch } });
          }
        }
        return true;
      } catch {
        return false;
      }
    },
    lockVault: () => set({ apiKeys: {}, vaultPassphrase: null, vaultLocked: Boolean(get().encryptedKeys) }),

    exportBackup: async (passphrase) => {
      const s = get();
      const payload = JSON.stringify({
        app: 'vaultmind', version: 1, exportedAt: new Date().toISOString(),
        chats: s.chats, folders: s.folders, customSkills: s.customSkills,
        enabledSkillIds: s.enabledSkillIds, prompts: s.prompts,
        plugins: s.plugins, settings: s.settings,
        // Keys are never exported in plain text; encrypted blob only if vault is set.
        encryptedKeys: s.encryptedKeys ?? null,
      });
      if (passphrase) {
        return JSON.stringify({ app: 'vaultmind', encrypted: true, blob: await encryptText(payload, passphrase) });
      }
      return payload;
    },
    importBackup: async (text, passphrase) => {
      let raw = text;
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (parsed.encrypted) {
        if (!passphrase) throw new Error('This backup is encrypted — enter its passphrase.');
        raw = await decryptText(parsed.blob as EncryptedBlob, passphrase);
      }
      const data = JSON.parse(raw) as Partial<Persisted> & { app?: string };
      if (data.app !== 'vaultmind') throw new Error('Not a VaultMind backup file.');
      const importedSettings = { ...defaultSettings, ...(data.settings ?? {}) };
      importedSettings.model = sanitizeModelId(importedSettings.provider, importedSettings.model ?? '');
      importedSettings.customModelList = (importedSettings.customModelList ?? [])
        .filter((m) => isValidModelId(m.id));
      mutate({
        chats: data.chats ?? [], folders: data.folders ?? [],
        customSkills: data.customSkills ?? [], prompts: data.prompts ?? [],
        enabledSkillIds: data.enabledSkillIds ?? [],
        plugins: { ...defaultPlugins, ...(data.plugins ?? {}) },
        settings: importedSettings,
        encryptedKeys: data.encryptedKeys ?? null,
        apiKeys: data.encryptedKeys ? {} : get().apiKeys,
        vaultLocked: Boolean(data.encryptedKeys),
        activeChatId: data.chats?.[0]?.id ?? null,
      });
    },
    exportSnapshot: async (scope, password, stripPii) => {
      const s = get();
      const chat = s.chats.find((c) => c.id === s.activeChatId) ?? s.chats[0];
      if (!chat) throw new Error('No chat to share yet.');
      const folder = s.folders.find((f) => f.id === chat.folderId) ?? null;
      const chats = scope === 'folder' && folder ? s.chats.filter((c) => c.folderId === folder.id) : [chat];
      const terms = s.settings.customPiiTerms.split(',').map((x) => x.trim()).filter(Boolean);
      const payload = buildSnapshot(chats, scope === 'folder' ? folder : null, stripPii, terms);
      return JSON.stringify({ app: 'vaultmind-snapshot', version: 1, encrypted: true, blob: await encryptText(JSON.stringify(payload), password) });
    },
    importSnapshot: async (text, password) => {
      const parsed = JSON.parse(text) as { app?: string; blob?: EncryptedBlob };
      if (parsed.app !== 'vaultmind-snapshot' || !parsed.blob) throw new Error('Not a VaultMind .vault.json snapshot.');
      const payload = parseSnapshot(JSON.parse(await decryptText(parsed.blob, password)));
      const s = get();
      const folderId = payload.folder ? uid() : null;
      const chats = payload.chats.map((c) => ({ ...c, id: uid(), folderId: payload.folder ? folderId : c.folderId }));
      mutate({
        folders: payload.folder && folderId ? [...s.folders, { ...payload.folder, id: folderId }] : s.folders,
        chats: [...chats, ...s.chats],
        activeChatId: chats[0]?.id ?? s.activeChatId,
      });
      return chats.length;
    },
    clearAll: async () => {
      await kvClear();
      set({
        chats: [], folders: [], customSkills: [], prompts: [], apiKeys: {},
        encryptedKeys: null, vaultPassphrase: null, vaultLocked: false, activeChatId: null,
        settings: defaultSettings, plugins: defaultPlugins,
        enabledSkillIds: [], activeSkillId: null,
      });
    },
  };
});

export function allSkills(s: State): Skill[] {
  return [...BUILT_IN_SKILLS, ...s.customSkills];
}
