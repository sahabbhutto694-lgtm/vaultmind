import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  BadgeCheck, Blocks, BookMarked, Check, Coins, Crown, Database, Download, Eye, EyeOff,
  Folder, HardDrive, Info, Keyboard, KeyRound, Lock, LockOpen, MessageSquare, Moon, Palette,
  Pencil, Plus, RefreshCw, ScrollText, Server, Settings as SettingsIcon, Share2, ShieldCheck,
  SlidersHorizontal, Sparkles, Sun, Trash2, Upload, Users,
} from 'lucide-react';
import { allSkills, useStore } from '../store/store';
import { PROVIDERS, PROVIDER_ORDER, geminiKeyWarning } from '../core/providers/providers';
import { Modal, StatusDot, Toggle, btnGhost, btnPrimary, inputCls, labelCls } from '../components/ui';
import { downloadText } from '../core/plugins/plugins';
import { probeMcpEndpoint, validateMcpUrl, type McpProbeResult } from '../core/plugins/mcp';
import type { McpServer, ProviderId } from '../types';

const APP_VERSION = '1.5.0';

type SectionId =
  | 'app-data' | 'connections' | 'share' | 'license'
  | 'general' | 'appearance' | 'privacy' | 'shortcuts'
  | 'mcp' | 'prompts';

const MENU: { group: string; items: { id: SectionId; label: string; badge?: string; icon: typeof Database }[] }[] = [
  {
    group: 'Account & Data',
    items: [
      { id: 'app-data', label: 'App Data', icon: Database },
      { id: 'connections', label: 'Connections & API Vault', icon: KeyRound },
      { id: 'share', label: 'Share Workspace', icon: Share2 },
      { id: 'mcp', label: 'Model Context Protocol (MCP)', icon: Server },
    ],
  },
  {
    group: 'Preferences',
    items: [
      { id: 'general', label: 'General & Theme', icon: SlidersHorizontal },
      { id: 'appearance', label: 'Chat Interface', icon: Palette },
      { id: 'privacy', label: 'Privacy & PII Shield', icon: ShieldCheck },
      { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: Keyboard },
      { id: 'prompts', label: 'Internal Prompts', icon: ScrollText },
    ],
  },
  {
    group: 'Licensing',
    items: [
      { id: 'license', label: 'Pro €29 One-Time License', badge: '€29 Once', icon: Crown },
    ],
  },
];

const SECTION_ALIASES: Record<string, SectionId> = {
  'app-data': 'app-data', appdata: 'app-data', data: 'app-data', app: 'app-data',
  connections: 'connections', connection: 'connections', vault: 'connections',
  'api-vault': 'connections', api: 'connections', keys: 'connections',
  'connections-api-vault': 'connections',
  share: 'share', 'share-workspace': 'share', workspace: 'share',
  license: 'license', licence: 'license', pro: 'license', 'license-pro': 'license',
  'license-pro-29-once': 'license',
  general: 'general',
  appearance: 'appearance', theme: 'appearance',
  privacy: 'privacy', pii: 'privacy', 'privacy-pii': 'privacy',
  'pii-shield': 'privacy', 'privacy-pii-shield': 'privacy',
  shortcuts: 'shortcuts', keyboard: 'shortcuts', 'keyboard-shortcuts': 'shortcuts',
  mcp: 'mcp', 'model-context-protocol': 'mcp', 'model-context-protocol-mcp': 'mcp',
  prompts: 'prompts', 'internal-prompts': 'prompts', internal: 'prompts',
};

function normalizeSection(raw?: string): SectionId {
  if (!raw) return 'app-data';
  const slug = raw.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return SECTION_ALIASES[slug] ?? 'app-data';
}

const cardCls =
  'rounded-2xl border border-line bg-white p-5 shadow-soft dark:border-white/10 dark:bg-elevated';
const btnSmall =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-canvas disabled:opacity-50 dark:border-white/10 dark:bg-surface dark:hover:bg-elevated';
const btnDanger =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50';
const kbdCls =
  'inline-flex min-w-8 items-center justify-center rounded-lg border border-line bg-canvas px-2 py-1 font-mono text-xs font-semibold text-ink dark:border-white/10 dark:bg-surface dark:text-gray-100';

function SectionHeader({ icon: Icon, title, desc }: { icon: typeof Database; title: string; desc: string }) {
  return (
    <div className="mb-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
        <Icon size={19} strokeWidth={1.75} className="shrink-0 text-cobalt" /> {title}
      </h2>
      <p className="mt-1 text-sm text-sub dark:text-slate-400">{desc}</p>
    </div>
  );
}

function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'good' }) {
  const cls =
    tone === 'warn'
      ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
      : tone === 'good'
        ? 'bg-emerald2/10 text-emerald2'
        : 'bg-canvas text-sub dark:bg-surface dark:text-slate-400';
  return (
    <p className={`flex items-start gap-2 rounded-xl p-3 text-sm ${cls}`}>
      <Info size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function formatMB(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb < 0.1 ? mb.toFixed(3) : mb.toFixed(2)} MB`;
}

interface StorageInfo {
  usage: number;
  quota: number | null;
  source: 'estimate' | 'json';
}

export default function SettingsView({ initialSection }: { initialSection?: string }) {
  const s = useStore();
  const [section, setSection] = useState<SectionId>(() => normalizeSection(initialSection));

  // Backup / danger zone
  const [backupPass, setBackupPass] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  // Storage meter
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [storageLoading, setStorageLoading] = useState(false);

  // Vault
  const [vaultPass, setVaultPass] = useState('');
  const [vaultBusy, setVaultBusy] = useState(false);
  const [visibleKeys, setVisibleKeys] = useState<Partial<Record<ProviderId, boolean>>>({});

  // MCP
  const [mcpForm, setMcpForm] = useState({ name: '', url: '', description: '' });
  const [mcpError, setMcpError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: '', url: '', description: '' });
  const [editError, setEditError] = useState('');
  const [probingKey, setProbingKey] = useState<string | null>(null);
  const [probeResults, setProbeResults] = useState<Record<string, McpProbeResult>>({});

  useEffect(() => {
    if (initialSection) setSection(normalizeSection(initialSection));
  }, [initialSection]);

  const skills = allSkills(s);
  const enabledSkillCount = skills.filter((sk) => s.enabledSkillIds.includes(sk.id)).length;
  const messageCount = s.chats.reduce((n, c) => n + c.messages.length, 0);
  const connectedProviders = PROVIDER_ORDER.filter((p) => (s.apiKeys[p] ?? '').trim()).length;
  const enabledMcp = s.settings.mcpServers.filter((m) => m.enabled);
  const piiTerms = useMemo(
    () => s.settings.customPiiTerms.split(',').map((t) => t.trim()).filter(Boolean),
    [s.settings.customPiiTerms],
  );

  async function refreshStorage() {
    setStorageLoading(true);
    const jsonBytes = new Blob([
      JSON.stringify({
        chats: s.chats, folders: s.folders, customSkills: s.customSkills,
        enabledSkillIds: s.enabledSkillIds, prompts: s.prompts,
        plugins: s.plugins, settings: s.settings, encryptedKeys: s.encryptedKeys ?? null,
      }),
    ]).size;
    try {
      const estimate = await navigator.storage?.estimate();
      if (estimate && typeof estimate.usage === 'number') {
        setStorage({
          usage: estimate.usage,
          quota: typeof estimate.quota === 'number' && estimate.quota > 0 ? estimate.quota : null,
          source: 'estimate',
        });
      } else {
        setStorage({
          usage: jsonBytes,
          quota: estimate && typeof estimate.quota === 'number' && estimate.quota > 0 ? estimate.quota : null,
          source: 'json',
        });
      }
    } catch {
      setStorage({ usage: jsonBytes, quota: null, source: 'json' });
    } finally {
      setStorageLoading(false);
    }
  }

  useEffect(() => {
    if (section === 'app-data') void refreshStorage();
    // Refresh when the section is opened; the button below re-checks on demand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

  async function handleExportBackup() {
    setBackupBusy(true);
    try {
      const text = await s.exportBackup(backupPass || undefined);
      downloadText(`vaultmind-backup-${new Date().toISOString().slice(0, 10)}.json`, text, 'application/json');
      s.toast(backupPass ? 'Encrypted backup downloaded.' : 'Backup downloaded (plain API keys are never included).');
    } catch (e) {
      s.toast(e instanceof Error ? e.message : 'Export failed.');
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleImportBackup(file: File) {
    setBackupBusy(true);
    try {
      await s.importBackup(await file.text(), backupPass || undefined);
      s.toast('Backup restored locally.');
      void refreshStorage();
    } catch (e) {
      s.toast(e instanceof Error ? e.message : 'Import failed.');
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleDeleteAll() {
    setDeleting(true);
    try {
      await s.clearAll();
      setDeleteOpen(false);
      setBackupPass('');
      setVaultPass('');
      s.toast('All local VaultMind data deleted.');
      void refreshStorage();
    } catch (e) {
      s.toast(e instanceof Error ? e.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleVaultSubmit() {
    setVaultBusy(true);
    try {
      if (s.vaultLocked) {
        const ok = await s.unlockVault(vaultPass);
        s.toast(ok ? 'Vault unlocked for this session.' : 'Wrong passphrase.');
        if (ok) setVaultPass('');
      } else {
        await s.setVaultPassphrase(vaultPass);
        setVaultPass('');
        s.toast(s.encryptedKeys ? 'Vault passphrase updated — keys re-encrypted.' : 'Keys encrypted with your passphrase.');
      }
    } catch (e) {
      s.toast(e instanceof Error ? e.message : 'Vault action failed.');
    } finally {
      setVaultBusy(false);
    }
  }

  async function probe(key: string, url: string) {
    let target: string;
    try {
      target = validateMcpUrl(url);
    } catch (e) {
      setProbeResults((r) => ({ ...r, [key]: { ok: false, detail: e instanceof Error ? e.message : 'Invalid URL.' } }));
      return;
    }
    setProbingKey(key);
    try {
      const result = await probeMcpEndpoint(target);
      setProbeResults((r) => ({ ...r, [key]: result }));
    } finally {
      setProbingKey(null);
    }
  }

  function handleAddMcp(e: FormEvent) {
    e.preventDefault();
    setMcpError('');
    const name = mcpForm.name.trim();
    if (!name) { setMcpError('Give the server a name.'); return; }
    let url: string;
    try {
      url = validateMcpUrl(mcpForm.url);
    } catch (err) {
      setMcpError(err instanceof Error ? err.message : 'That is not a valid URL.');
      return;
    }
    if (s.settings.mcpServers.some((m) => m.url === url)) {
      setMcpError('That endpoint is already in your list.');
      return;
    }
    s.addMcpServer({ name, url, description: mcpForm.description.trim(), enabled: true });
    setMcpForm({ name: '', url: '', description: '' });
    setProbeResults((r) => { const next = { ...r }; delete next.new; return next; });
    s.toast(`MCP server “${name}” added.`);
  }

  function startEdit(server: McpServer) {
    setEditingId(server.id);
    setEditForm({ name: server.name, url: server.url, description: server.description });
    setEditError('');
  }

  function handleSaveEdit(id: string) {
    const name = editForm.name.trim();
    if (!name) { setEditError('Give the server a name.'); return; }
    let url: string;
    try {
      url = validateMcpUrl(editForm.url);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'That is not a valid URL.');
      return;
    }
    if (s.settings.mcpServers.some((m) => m.id !== id && m.url === url)) {
      setEditError('Another server already uses that endpoint.');
      return;
    }
    s.updateMcpServer(id, { name, url, description: editForm.description.trim() });
    setEditingId(null);
    s.toast('MCP server updated.');
  }

  // Raw percentage for the label (so tiny usage reads "< 0.1%", not a
  // clamped "1.0%"); the bar itself keeps a minimum visible sliver.
  const storagePct = storage?.quota
    ? Math.min(100, (storage.usage / storage.quota) * 100)
    : 0;
  const storageBarPct = storage && storage.usage > 0 ? Math.max(storagePct, 1) : storagePct;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6">
      <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
        <SettingsIcon size={20} strokeWidth={1.75} className="text-cobalt" /> Settings
      </h1>
      <p className="mt-1 text-sm text-sub dark:text-slate-400">
        Everything here is stored on this device. VaultMind has no server, so there is no account to manage.
      </p>

      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[250px_1fr]">
        {/* ---------- Left menu ---------- */}
        <nav aria-label="Settings sections" className={`${cardCls} p-3 lg:sticky lg:top-4`}>
          {MENU.map(({ group, items }, gi) => (
            <div key={group} className={gi > 0 ? 'mt-4' : ''}>
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-sub dark:text-slate-500">
                {group}
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-1 md:grid-cols-4 lg:grid-cols-1">
                {items.map(({ id, label, badge, icon: Icon }) => {
                  const active = section === id;
                  return (
                    <button
                      key={id}
                      onClick={() => setSection(id)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm ${
                        active
                          ? 'bg-cobalt/10 font-medium text-cobalt'
                          : 'text-sub hover:bg-canvas dark:text-slate-400 dark:hover:bg-surface'
                      }`}
                    >
                      <Icon size={16} strokeWidth={1.75} className="shrink-0" />
                      <span className="min-w-0 flex-1 leading-snug">{label}</span>
                      {badge && (
                        <span className="shrink-0 rounded-full bg-emerald2/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald2">
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* ---------- Right panel ---------- */}
        <div className="min-w-0">
          {section === 'app-data' && (
            <div className="space-y-4">
              <section className={cardCls}>
                <SectionHeader icon={Database} title="App Data"
                  desc="Your workspace lives in this browser's local storage — chats, folders, skills, prompts and settings never leave the device unless you export them." />
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="rounded-full bg-cobalt/10 px-2.5 py-1 text-xs font-semibold text-cobalt">
                    VaultMind v{APP_VERSION}
                  </span>
                  <span className="rounded-full bg-emerald2/10 px-2.5 py-1 text-xs font-semibold text-emerald2">
                    100% local · no account
                  </span>
                  <span className="text-xs text-sub dark:text-slate-500">
                    {s.settings.installedPlugins.length} plugins installed · {enabledMcp.length} MCP endpoints enabled
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                  {[
                    { label: 'Chats', value: s.chats.length, sub: `${messageCount} messages`, icon: MessageSquare },
                    { label: 'Folders', value: s.folders.length, sub: 'project folders', icon: Folder },
                    { label: 'Skills', value: skills.length, sub: `${enabledSkillCount} enabled · ${s.customSkills.length} custom`, icon: Blocks },
                    { label: 'Prompts', value: s.prompts.length, sub: 'saved prompts', icon: BookMarked },
                  ].map(({ label, value, sub, icon: Icon }) => (
                    <div key={label} className="rounded-2xl border border-line bg-canvas p-4 dark:border-white/10 dark:bg-surface">
                      <Icon size={17} strokeWidth={1.75} className="text-cobalt" />
                      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
                      <p className="text-sm font-medium">{label}</p>
                      <p className="text-xs text-sub dark:text-slate-500">{sub}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-5 border-t border-line pt-4 dark:border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-medium">
                      <HardDrive size={16} strokeWidth={1.75} className="text-cobalt" />
                      Storage on this device
                    </h3>
                    <button className={btnSmall} disabled={storageLoading} onClick={() => void refreshStorage()}>
                      <RefreshCw size={13} strokeWidth={1.75} className={storageLoading ? 'animate-spin' : ''} />
                      {storageLoading ? 'Checking…' : 'Re-check'}
                    </button>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Storage used on this device"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={storage?.quota ? Math.round(storagePct) : undefined}
                    className="mt-3 h-2.5 overflow-hidden rounded-full bg-line dark:bg-white/10"
                  >
                    <div
                      className="h-full rounded-full bg-cobalt transition-all"
                      style={{ width: storage ? (storage.quota ? `${storageBarPct}%` : '100%') : '0%' }}
                    />
                  </div>
                  <p className="mt-2 text-sm text-sub dark:text-slate-400">
                    {!storage
                      ? 'Measuring local storage…'
                      : storage.quota
                        ? `${formatMB(storage.usage)} of ${formatMB(storage.quota)} used (${storagePct < 0.1 ? '< 0.1' : storagePct.toFixed(1)}%)`
                        : `About ${formatMB(storage.usage)} used — this browser did not report a storage quota.`}
                    {storage && (
                      <span className="text-xs text-sub dark:text-slate-500">
                        {' '}({storage.source === 'estimate' ? 'browser storage estimate for this site' : 'estimated from your workspace JSON size'})
                      </span>
                    )}
                  </p>
                </div>
              </section>

              <section className={cardCls}>
                <h3 className="font-medium tracking-tight">Export &amp; import backup</h3>
                <p className="mt-1 text-sm text-sub dark:text-slate-400">
                  A backup contains chats, folders, skills, prompts, plugins and settings. Plain API keys are
                  never exported — only the encrypted vault blob, if you set a vault passphrase. Add a backup
                  passphrase to encrypt the whole file; you will need the same passphrase to import it.
                </p>
                <div className="mt-3 max-w-md">
                  <label htmlFor="backup-pass" className={labelCls}>Backup passphrase (optional)</label>
                  <input
                    id="backup-pass" type="password" autoComplete="new-password" className={inputCls}
                    value={backupPass} onChange={(e) => setBackupPass(e.target.value)}
                    placeholder="Leave empty for plain JSON"
                  />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className={btnPrimary} disabled={backupBusy} onClick={() => void handleExportBackup()}>
                    <Download size={15} strokeWidth={1.75} /> Export Backup
                  </button>
                  <input
                    ref={importRef} type="file" accept=".json,application/json" className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleImportBackup(f);
                    }}
                  />
                  <button className={btnGhost} disabled={backupBusy} onClick={() => importRef.current?.click()}>
                    <Upload size={15} strokeWidth={1.75} /> Import Backup
                  </button>
                </div>
                <p className="mt-2 text-xs text-sub dark:text-slate-500">
                  Importing replaces the workspace currently on this device. Export first if you want to keep it.
                </p>
              </section>

              <section className="rounded-2xl border border-red-200 bg-white p-5 shadow-soft dark:border-red-500/20 dark:bg-elevated">
                <h3 className="font-medium tracking-tight text-red-600">Delete all local data</h3>
                <p className="mt-1 text-sm text-sub dark:text-slate-400">
                  Permanently removes every chat, folder, skill, prompt, setting and API key stored in this
                  browser. There is no server copy to restore from.
                </p>
                <button className={`${btnDanger} mt-3`} onClick={() => setDeleteOpen(true)}>
                  <Trash2 size={15} strokeWidth={1.75} /> Delete All Local Data
                </button>
              </section>
            </div>
          )}

          {section === 'connections' && (
            <div className="space-y-4">
              <section className={cardCls}>
                <SectionHeader icon={KeyRound} title="Connections & API Vault"
                  desc="Bring your own key. Keys are stored only in this browser and sent only to the provider you choose — never to VaultMind, because VaultMind has no server." />
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1 dark:bg-surface">
                    <StatusDot on={connectedProviders > 0} />
                    {connectedProviders} of {PROVIDER_ORDER.length} providers connected
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1 dark:bg-surface">
                    <StatusDot on={Boolean(s.encryptedKeys) && !s.vaultLocked} />
                    {s.vaultLocked ? 'Vault locked' : s.encryptedKeys ? 'Vault encrypted & unlocked' : 'Vault not encrypted'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1 dark:bg-surface">
                    <StatusDot on={enabledMcp.length > 0} />
                    {enabledMcp.length} MCP endpoint{enabledMcp.length === 1 ? '' : 's'} enabled
                  </span>
                </div>

                {s.vaultLocked && (
                  <div className="mt-4">
                    <Note tone="warn">
                      Vault is locked. Unlock it below before viewing or changing keys — key fields stay
                      disabled while locked so nothing overwrites your encrypted keys.
                    </Note>
                  </div>
                )}

                <div className="mt-4 space-y-3">
                  {PROVIDER_ORDER.map((p) => {
                    const connected = Boolean((s.apiKeys[p] ?? '').trim());
                    const visible = Boolean(visibleKeys[p]);
                    return (
                      <div key={p}>
                        <label htmlFor={`key-${p}`} className={labelCls}>
                          <span className="inline-flex items-center gap-1.5">
                            <StatusDot on={connected} /> {PROVIDERS[p].label} key
                            <span className={connected ? 'normal-case tracking-normal text-emerald2' : 'normal-case tracking-normal'}>
                              {connected ? '· connected' : '· not set'}
                            </span>
                          </span>
                        </label>
                        <div className="flex gap-2">
                          <input
                            id={`key-${p}`}
                            type={visible ? 'text' : 'password'}
                            autoComplete="off" spellCheck={false}
                            className={`${inputCls} font-mono`}
                            placeholder={PROVIDERS[p].keyHint}
                            disabled={s.vaultLocked}
                            value={s.apiKeys[p] ?? ''}
                            onChange={(e) => void s.setApiKey(p, e.target.value)}
                          />
                          <button
                            className={btnSmall} disabled={s.vaultLocked}
                            aria-label={`${visible ? 'Hide' : 'Show'} ${PROVIDERS[p].label} key`}
                            onClick={() => setVisibleKeys((v) => ({ ...v, [p]: !visible }))}
                          >
                            {visible ? <EyeOff size={14} strokeWidth={1.75} /> : <Eye size={14} strokeWidth={1.75} />}
                          </button>
                          {connected && (
                            <button
                              className={btnSmall} disabled={s.vaultLocked}
                              aria-label={`Clear ${PROVIDERS[p].label} key`}
                              onClick={() => void s.setApiKey(p, '')}
                            >
                              <Trash2 size={14} strokeWidth={1.75} /> Clear
                            </button>
                          )}
                        </div>
                        {p === 'gemini' && geminiKeyWarning(s.apiKeys[p] ?? '') && (
                          <p role="alert" className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                            {geminiKeyWarning(s.apiKeys[p] ?? '')}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className={cardCls}>
                <h3 className="flex items-center gap-2 font-medium tracking-tight">
                  <ShieldCheck size={17} strokeWidth={1.75} className="text-emerald2" /> Vault passphrase
                </h3>
                <p className="mt-1 text-sm text-sub dark:text-slate-400">
                  Encrypts every API key above with <strong>AES-256-GCM</strong>, with the key derived from your
                  passphrase via <strong>PBKDF2 (250k iterations)</strong>. The passphrase itself is never stored —
                  it only lives in this session while the vault is unlocked.
                </p>
                {!s.encryptedKeys && (
                  <div className="mt-3">
                    <Note tone="warn">
                      No vault passphrase set: keys are stored in this browser's IndexedDB in plain form.
                      Set a passphrase to encrypt them.
                    </Note>
                  </div>
                )}
                <div className="mt-3">
                  <label htmlFor="vault-pass" className={labelCls}>
                    {s.vaultLocked ? 'Passphrase to unlock' : s.encryptedKeys ? 'New passphrase' : 'Passphrase'}
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="vault-pass" type="password"
                      autoComplete={s.vaultLocked ? 'current-password' : 'new-password'}
                      className={inputCls} value={vaultPass}
                      onChange={(e) => setVaultPass(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && vaultPass && (s.vaultLocked || vaultPass.length >= 8)) {
                          void handleVaultSubmit();
                        }
                      }}
                      placeholder="Passphrase"
                    />
                    <button
                      className={btnPrimary}
                      disabled={vaultBusy || !vaultPass || (!s.vaultLocked && vaultPass.length < 8)}
                      onClick={() => void handleVaultSubmit()}
                    >
                      {s.vaultLocked
                        ? <><LockOpen size={15} strokeWidth={1.75} /> Unlock</>
                        : <><Lock size={15} strokeWidth={1.75} /> {s.encryptedKeys ? 'Re-encrypt keys' : 'Encrypt keys'}</>}
                    </button>
                    {s.encryptedKeys && !s.vaultLocked && (
                      <button
                        className={btnGhost}
                        onClick={() => { s.lockVault(); setVaultPass(''); s.toast('Vault locked.'); }}
                      >
                        <Lock size={15} strokeWidth={1.75} /> Lock now
                      </button>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-sub dark:text-slate-500">
                    Minimum 8 characters. If you forget the passphrase, encrypted keys cannot be recovered —
                    that is the point. Locking clears the decrypted keys from memory until you unlock again.
                  </p>
                </div>
              </section>

              <section className={cardCls}>
                <h3 className="flex items-center gap-2 font-medium tracking-tight">
                  <Server size={17} strokeWidth={1.75} className="text-cobalt" /> Connected MCP endpoints
                </h3>
                {s.settings.mcpServers.length === 0 ? (
                  <p className="mt-2 text-sm text-sub dark:text-slate-400">
                    No MCP endpoints configured yet.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {s.settings.mcpServers.map((m) => (
                      <li key={m.id} className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 text-sm dark:border-white/10">
                        <StatusDot on={m.enabled} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{m.name}</span>
                          <span className="block truncate font-mono text-xs text-sub dark:text-slate-500">{m.url}</span>
                        </span>
                        <span className={`shrink-0 text-xs font-semibold ${m.enabled ? 'text-emerald2' : 'text-sub dark:text-slate-500'}`}>
                          {m.enabled ? 'Enabled' : 'Off'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <button className={`${btnGhost} mt-3`} onClick={() => setSection('mcp')}>
                  <Server size={15} strokeWidth={1.75} /> Manage MCP servers
                </button>
              </section>
            </div>
          )}

          {section === 'share' && (
            <div className="space-y-4">
              <section className={cardCls}>
                <SectionHeader icon={Share2} title="Share Workspace"
                  desc="Share a chat or a whole project folder as an encrypted snapshot file — no server, no account, and your API keys are never included." />
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-2xl border border-line bg-canvas p-4 dark:border-white/10 dark:bg-surface">
                    <Download size={17} strokeWidth={1.75} className="text-cobalt" />
                    <h3 className="mt-2 font-medium tracking-tight">Snapshot Share — live now, $0</h3>
                    <p className="mt-1 text-sm text-sub dark:text-slate-400">
                      Export an encrypted <span className="font-mono">.vault.json</span> file (AES-256-GCM) that
                      another person can import into VaultMind. You choose the scope — current chat or project
                      folder — and can strip PII before sharing.
                    </p>
                    <p className="mt-2 text-xs text-sub dark:text-slate-500">
                      On this device: {s.chats.length} chat{s.chats.length === 1 ? '' : 's'} ·{' '}
                      {s.folders.length} folder{s.folders.length === 1 ? '' : 's'} available to share.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-line bg-canvas p-4 dark:border-white/10 dark:bg-surface">
                    <Users size={17} strokeWidth={1.75} className="text-cobalt" />
                    <h3 className="mt-2 font-medium tracking-tight">Live Team Collab — preview</h3>
                    <p className="mt-1 text-sm text-sub dark:text-slate-400">
                      Shared workspace links are coming: invite guests while your API key stays private on your
                      device. Guests never see or use your key directly, and sensitive actions — changing the
                      model, disabling the PII Shield, installing skills, deleting chats — will need your live
                      Approve / Deny.
                    </p>
                  </div>
                </div>
                <ul className="mt-4 space-y-1.5 text-sm text-sub dark:text-slate-400">
                  {[
                    'API keys are never included in a snapshot.',
                    'Send the snapshot password through a different channel than the file.',
                    'PII stripping replaces emails, IBANs, cards and client names with tokens before export.',
                  ].map((line) => (
                    <li key={line} className="flex gap-2">
                      <Check size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-emerald2" /> {line}
                    </li>
                  ))}
                </ul>
                <button className={`${btnPrimary} mt-4`} onClick={() => s.setShareOpen(true)}>
                  <Share2 size={15} strokeWidth={1.75} /> Open Share Workspace
                </button>
              </section>
            </div>
          )}

          {section === 'license' && (
            <div className="space-y-4">
              <section className={cardCls}>
                <SectionHeader icon={Crown} title="License & Pro"
                  desc="The local-first workspace is free. Pro is a one-time license for people who want more room and sync — no subscription, ever." />
                <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
                  <span className="text-4xl font-semibold tracking-tight">€29</span>
                  <span className="pb-1 text-sm font-medium text-sub dark:text-slate-400">
                    once · lifetime updates · no subscription
                  </span>
                  <span className="mb-1 rounded-full bg-canvas px-2.5 py-1 text-xs font-semibold text-sub dark:bg-surface dark:text-slate-400">
                    Current plan: Free
                  </span>
                </div>
                <ul className="mt-4 space-y-2 text-sm">
                  {[
                    'Unlimited custom skills and project folders',
                    'Encrypted multi-device backup sync (your storage, your keys)',
                    'Priority skill packs for European freelancers',
                    'Lifetime updates — pay once, own it',
                  ].map((line) => (
                    <li key={line} className="flex gap-2">
                      <BadgeCheck size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-emerald2" /> {line}
                    </li>
                  ))}
                </ul>
                <button className={`${btnPrimary} mt-5`} onClick={() => s.setProOpen(true)}>
                  <Crown size={15} strokeWidth={1.75} /> View VaultMind Pro — €29 once
                </button>
                <div className="mt-4">
                  <Note>
                    Checkout is a launch-ready Paddle placeholder — it is not live yet and{' '}
                    <strong>nothing will be charged here</strong>. When Pro launches it will be sold through
                    Paddle; until then, everything in this build stays free.
                  </Note>
                </div>
              </section>
            </div>
          )}

          {section === 'general' && (
            <div className="space-y-4">
              <section className={cardCls}>
                <SectionHeader icon={SlidersHorizontal} title="General"
                  desc="Everyday preferences. Changes save automatically on this device." />

                <div>
                  <span className={labelCls}>
                    <span className="inline-flex items-center gap-1.5">
                      <Coins size={13} strokeWidth={1.75} /> Cost display currency
                    </span>
                  </span>
                  <div className="flex gap-2" role="group" aria-label="Cost display currency">
                    {([
                      { value: 'EUR', label: '€ EUR' },
                      { value: 'USD', label: '$ USD' },
                    ] as const).map(({ value, label }) => {
                      const active = s.settings.currency === value;
                      return (
                        <button
                          key={value}
                          aria-pressed={active}
                          onClick={() => s.setSettings({ currency: value })}
                          className={`rounded-xl border px-4 py-2.5 text-sm font-medium ${
                            active
                              ? 'border-cobalt bg-cobalt/10 text-cobalt'
                              : 'border-line bg-white hover:bg-canvas dark:border-white/10 dark:bg-surface dark:hover:bg-elevated'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-xs text-sub dark:text-slate-500">
                    Used for the estimated cost shown next to model replies. Estimates only — your provider bills you directly.
                  </p>
                </div>

                <div className="mt-5 flex items-start justify-between gap-4 border-t border-line pt-5 dark:border-white/10">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-medium">
                      <Sparkles size={16} strokeWidth={1.75} className="text-cobalt" /> Demo Mode
                    </h3>
                    <p className="mt-1 max-w-md text-sm text-sub dark:text-slate-400">
                      Realistic simulated replies with no API key and no network — for testing the workspace,
                      skills and artifacts before connecting a provider.
                    </p>
                  </div>
                  <Toggle
                    on={s.settings.demoMode}
                    onChange={(v) => s.setSettings({ demoMode: v })}
                    label="Demo Mode"
                  />
                </div>
                {s.settings.demoMode && (
                  <div className="mt-3">
                    <Note tone="warn">
                      Demo Mode is on: chat replies are simulated locally and no provider is contacted.
                      Turn it off to chat with a real model.
                    </Note>
                  </div>
                )}
              </section>
            </div>
          )}

          {section === 'appearance' && (
            <div className="space-y-4">
              <section className={cardCls}>
                <SectionHeader icon={Palette} title="Appearance"
                  desc="Theme and spacing for this device. Changes apply immediately and save automatically." />

                <span className={labelCls}>Theme</span>
                <div className="flex gap-2" role="group" aria-label="Theme">
                  {([
                    { value: 'light', label: 'Light', icon: Sun },
                    { value: 'dark', label: 'Dark', icon: Moon },
                  ] as const).map(({ value, label, icon: Icon }) => {
                    const active = s.theme === value;
                    return (
                      <button
                        key={value}
                        aria-pressed={active}
                        onClick={() => s.setTheme(value)}
                        className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium ${
                          active
                            ? 'border-cobalt bg-cobalt/10 text-cobalt'
                            : 'border-line bg-white hover:bg-canvas dark:border-white/10 dark:bg-surface dark:hover:bg-elevated'
                        }`}
                      >
                        <Icon size={16} strokeWidth={1.75} /> {label}
                        {active && <Check size={14} strokeWidth={1.75} />}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 max-w-xs">
                  <label htmlFor="density" className={labelCls}>Message density</label>
                  <select
                    id="density" className={inputCls} value={s.settings.density}
                    onChange={(e) => s.setSettings({ density: e.target.value as 'comfortable' | 'compact' })}
                  >
                    <option value="comfortable">Comfortable</option>
                    <option value="compact">Compact</option>
                  </select>
                  <p className="mt-2 text-xs text-sub dark:text-slate-500">
                    Compact fits more messages on screen; comfortable gives each reply more breathing room.
                  </p>
                </div>

                <div className="mt-5 rounded-2xl border border-line bg-canvas p-4 dark:border-white/10 dark:bg-surface">
                  <p className={labelCls}>Preview · {s.settings.density}</p>
                  <div className={s.settings.density === 'compact' ? 'space-y-1.5' : 'space-y-4'}>
                    {['Summarise this contract for me.', 'Here is the short version, with the risky clauses flagged.'].map((line, i) => (
                      <div
                        key={line}
                        className={`max-w-md rounded-2xl px-3.5 text-sm ${
                          s.settings.density === 'compact' ? 'py-1.5' : 'py-3'
                        } ${i === 0 ? 'ml-auto bg-cobalt text-white' : 'border border-line bg-white dark:border-white/10 dark:bg-elevated'}`}
                      >
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          )}

          {section === 'privacy' && (
            <div className="space-y-4">
              <section className={cardCls}>
                <SectionHeader icon={ShieldCheck} title="Privacy & PII Shield"
                  desc="The PII Shield masks sensitive values on your device before anything is sent to a provider, then restores them in the reply. The provider only ever sees tokens." />

                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-medium">PII Shield on by default</h3>
                    <p className="mt-1 max-w-md text-sm text-sub dark:text-slate-400">
                      Masks emails, IBANs, cards, phone numbers and your custom terms below in every message.
                      You can still toggle it per chat from the chat toolbar.
                      {!s.settings.installedPlugins.includes('piiShield') &&
                        ' Note: the PII Shield plugin is not currently installed — install it in the Plugins Hub for masking to run.'}
                    </p>
                  </div>
                  <Toggle
                    on={s.plugins.piiShield}
                    onChange={(v) => s.setPlugin('piiShield', v)}
                    label="PII Shield on by default"
                  />
                </div>

                <div className="mt-5 border-t border-line pt-5 dark:border-white/10">
                  <label htmlFor="custom-pii-terms" className={labelCls}>
                    Custom terms to always mask
                  </label>
                  <input
                    id="custom-pii-terms" className={inputCls}
                    value={s.settings.customPiiTerms}
                    onChange={(e) => s.setSettings({ customPiiTerms: e.target.value })}
                    placeholder="Acme GmbH, Jane Client, Project Falcon"
                  />
                  <p className="mt-2 text-xs text-sub dark:text-slate-500">
                    Comma-separated client names, company names or project codenames. Matched exactly, masked
                    locally, saved automatically on this device — the list itself is never sent anywhere.
                  </p>
                  {piiTerms.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {piiTerms.map((term) => (
                        <span key={term} className="inline-flex items-center gap-1 rounded-full bg-emerald2/10 px-2.5 py-1 text-xs font-medium text-emerald2">
                          <ShieldCheck size={12} strokeWidth={1.75} /> {term}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <ul className="mt-5 space-y-1.5 border-t border-line pt-5 text-sm text-sub dark:border-white/10 dark:text-slate-400">
                  {[
                    'Masking and restoring happen 100% in your browser.',
                    'API keys stay in the local vault and are never included in backups or snapshots in plain text.',
                    'VaultMind has no server, so there is no copy of your chats outside this device.',
                  ].map((line) => (
                    <li key={line} className="flex gap-2">
                      <Check size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-emerald2" /> {line}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}

          {section === 'shortcuts' && (
            <div className="space-y-4">
              <section className={cardCls}>
                <SectionHeader icon={Keyboard} title="Keyboard Shortcuts"
                  desc="The handful of keys VaultMind listens for. Shortcuts never fire while you are typing in a field, except where noted." />
                <ul className="divide-y divide-line dark:divide-white/10">
                  {[
                    { keys: ['/'], action: 'Focus the chat input', note: 'Jumps straight to the message box in Chat so you can start typing.' },
                    { keys: ['⌘', 'K'], action: 'Search', note: 'Opens search. On Windows and Linux, use Ctrl + K instead.' },
                    { keys: ['Esc'], action: 'Close dialog or panel', note: 'Closes the open modal, share/pro dialog or side panel.' },
                    { keys: ['Enter'], action: 'Send message', note: 'Sends from the chat input.' },
                    { keys: ['Shift', 'Enter'], action: 'New line', note: 'Adds a line break in the chat input without sending.' },
                  ].map(({ keys, action, note }) => (
                    <li key={action} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3.5">
                      <span className="flex shrink-0 items-center gap-1">
                        {keys.map((k) => (
                          <kbd key={k} className={kbdCls}>{k}</kbd>
                        ))}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{action}</span>
                        <span className="block text-xs text-sub dark:text-slate-500">{note}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2">
                  <Note>
                    Note: <span className="font-mono font-semibold">/</span> focuses the chat input — if you are
                    already typing in another field, it simply types the slash character there.
                  </Note>
                </div>
              </section>
            </div>
          )}

          {section === 'mcp' && (
            <div className="space-y-4">
              <section className={cardCls}>
                <SectionHeader icon={Server} title="Model Context Protocol (MCP)"
                  desc="Connect MCP endpoints (remote Streamable-HTTP/SSE servers or a localhost bridge). Requests go directly from this browser to the endpoint you configure — nothing is proxied through VaultMind." />

                {s.settings.mcpServers.length === 0 ? (
                  <Note>No MCP servers yet. Add one below, then use Test connection to check it answers.</Note>
                ) : (
                  <ul className="space-y-3">
                    {s.settings.mcpServers.map((server) => {
                      const result = probeResults[server.id];
                      const editing = editingId === server.id;
                      return (
                        <li key={server.id} className="rounded-2xl border border-line p-4 dark:border-white/10">
                          <div className="flex items-start gap-3">
                            <StatusDot on={server.enabled} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium">{server.name}</p>
                              <p className="break-all font-mono text-xs text-sub dark:text-slate-500">{server.url}</p>
                              {server.description && (
                                <p className="mt-1 text-sm text-sub dark:text-slate-400">{server.description}</p>
                              )}
                            </div>
                            <Toggle
                              on={server.enabled}
                              onChange={(v) => s.updateMcpServer(server.id, { enabled: v })}
                              label={`Enable ${server.name}`}
                            />
                          </div>

                          {editing ? (
                            <div className="mt-3 space-y-3 border-t border-line pt-3 dark:border-white/10">
                              <div>
                                <label htmlFor={`mcp-edit-name-${server.id}`} className={labelCls}>Name</label>
                                <input id={`mcp-edit-name-${server.id}`} className={inputCls} value={editForm.name}
                                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
                              </div>
                              <div>
                                <label htmlFor={`mcp-edit-url-${server.id}`} className={labelCls}>Endpoint URL</label>
                                <input id={`mcp-edit-url-${server.id}`} className={`${inputCls} font-mono`} value={editForm.url}
                                  onChange={(e) => setEditForm({ ...editForm, url: e.target.value })}
                                  placeholder="https://example.com/mcp" />
                              </div>
                              <div>
                                <label htmlFor={`mcp-edit-desc-${server.id}`} className={labelCls}>Description (optional)</label>
                                <input id={`mcp-edit-desc-${server.id}`} className={inputCls} value={editForm.description}
                                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
                              </div>
                              {editError && <p className="text-sm text-red-600">{editError}</p>}
                              <div className="flex flex-wrap gap-2">
                                <button className={btnPrimary} onClick={() => handleSaveEdit(server.id)}>
                                  <Check size={15} strokeWidth={1.75} /> Save changes
                                </button>
                                <button className={btnGhost} onClick={() => setEditingId(null)}>Cancel</button>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                className={btnSmall} disabled={probingKey === server.id}
                                onClick={() => void probe(server.id, server.url)}
                              >
                                <RefreshCw size={13} strokeWidth={1.75} className={probingKey === server.id ? 'animate-spin' : ''} />
                                {probingKey === server.id ? 'Testing…' : 'Test connection'}
                              </button>
                              <button className={btnSmall} onClick={() => startEdit(server)}>
                                <Pencil size={13} strokeWidth={1.75} /> Edit
                              </button>
                              <button
                                className={btnSmall}
                                onClick={() => {
                                  s.removeMcpServer(server.id);
                                  if (editingId === server.id) setEditingId(null);
                                  s.toast(`MCP server “${server.name}” removed.`);
                                }}
                              >
                                <Trash2 size={13} strokeWidth={1.75} /> Delete
                              </button>
                            </div>
                          )}

                          {result && (
                            <p className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-sm ${
                              result.ok
                                ? 'bg-emerald2/10 text-emerald2'
                                : 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'
                            }`}>
                              {result.ok
                                ? <Check size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                                : <Info size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />}
                              <span>{result.detail}</span>
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className={cardCls}>
                <h3 className="font-medium tracking-tight">Add MCP server</h3>
                <form className="mt-3 space-y-3" onSubmit={handleAddMcp}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="mcp-new-name" className={labelCls}>Name</label>
                      <input id="mcp-new-name" className={inputCls} value={mcpForm.name}
                        onChange={(e) => setMcpForm({ ...mcpForm, name: e.target.value })}
                        placeholder="GitHub MCP, Local bridge…" />
                    </div>
                    <div>
                      <label htmlFor="mcp-new-url" className={labelCls}>Endpoint URL</label>
                      <input id="mcp-new-url" className={`${inputCls} font-mono`} value={mcpForm.url}
                        onChange={(e) => setMcpForm({ ...mcpForm, url: e.target.value })}
                        placeholder="https://example.com/mcp" />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="mcp-new-desc" className={labelCls}>Description (optional)</label>
                    <input id="mcp-new-desc" className={inputCls} value={mcpForm.description}
                      onChange={(e) => setMcpForm({ ...mcpForm, description: e.target.value })}
                      placeholder="What tools does this server expose?" />
                  </div>
                  {mcpError && <p className="text-sm text-red-600">{mcpError}</p>}
                  {probeResults.new && (
                    <p className={`flex items-start gap-2 rounded-xl p-3 text-sm ${
                      probeResults.new.ok
                        ? 'bg-emerald2/10 text-emerald2'
                        : 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'
                    }`}>
                      {probeResults.new.ok
                        ? <Check size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                        : <Info size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />}
                      <span>{probeResults.new.detail}</span>
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" className={btnPrimary}>
                      <Plus size={15} strokeWidth={1.75} /> Add server
                    </button>
                    <button
                      type="button" className={btnGhost}
                      disabled={probingKey === 'new' || !mcpForm.url.trim()}
                      onClick={() => void probe('new', mcpForm.url)}
                    >
                      <RefreshCw size={15} strokeWidth={1.75} className={probingKey === 'new' ? 'animate-spin' : ''} />
                      {probingKey === 'new' ? 'Testing…' : 'Test connection'}
                    </button>
                  </div>
                </form>
              </section>

              <section className={cardCls}>
                <h3 className="flex items-center gap-2 font-medium tracking-tight">
                  <ShieldCheck size={17} strokeWidth={1.75} className="text-emerald2" /> Safety rules
                </h3>
                <ul className="mt-3 space-y-2 text-sm text-sub dark:text-slate-400">
                  {[
                    'Endpoints must use https:// — plain http:// is accepted only for localhost bridges on your own machine.',
                    'Only connect servers you trust: an MCP server can expose tools that read or change data on the systems behind it.',
                    'Requests go browser-direct with no VaultMind proxy, so a server without CORS headers may be unreachable from here even if it is online.',
                    'Never paste API keys or passwords into a server name, description or URL — use the server’s own authentication instead.',
                    'Switch a server off or delete it when you stop using it; disabled endpoints are never contacted.',
                  ].map((line) => (
                    <li key={line} className="flex gap-2">
                      <Check size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-emerald2" /> {line}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}

          {section === 'prompts' && (
            <div className="space-y-4">
              <section className={cardCls}>
                <SectionHeader icon={ScrollText} title="Internal Prompts"
                  desc="Standing instructions VaultMind adds for you. Both fields save automatically on this device as you type." />

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="optimizer-prompt" className={labelCls}>Prompt Optimizer instruction</label>
                    <span className="flex items-center gap-2 text-xs text-sub dark:text-slate-500">
                      {s.settings.optimizerPrompt.length} characters
                      {s.settings.optimizerPrompt && (
                        <button className={btnSmall} onClick={() => s.setSettings({ optimizerPrompt: '' })}>
                          Clear
                        </button>
                      )}
                    </span>
                  </div>
                  <textarea
                    id="optimizer-prompt" className={`${inputCls} font-mono`} rows={6}
                    value={s.settings.optimizerPrompt}
                    onChange={(e) => s.setSettings({ optimizerPrompt: e.target.value })}
                    placeholder={'e.g. Always structure my prompt for a European freelancer audience, keep it under 200 words, and ask for a checklist at the end.'}
                  />
                  <p className="mt-2 text-xs text-sub dark:text-slate-500">
                    Prepended to the locally optimized prompt when you use the Prompt Optimizer in chat.
                    Leave empty to use the built-in optimizer structure only.
                  </p>
                </div>

                <div className="mt-6 border-t border-line pt-5 dark:border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="system-prompt" className={labelCls}>Default system prompt</label>
                    <span className="flex items-center gap-2 text-xs text-sub dark:text-slate-500">
                      {s.settings.systemPrompt.length} characters
                      {s.settings.systemPrompt && (
                        <button className={btnSmall} onClick={() => s.setSettings({ systemPrompt: '' })}>
                          Clear
                        </button>
                      )}
                    </span>
                  </div>
                  <textarea
                    id="system-prompt" className={`${inputCls} font-mono`} rows={8}
                    value={s.settings.systemPrompt}
                    onChange={(e) => s.setSettings({ systemPrompt: e.target.value })}
                    placeholder={'e.g. You are a precise assistant for a European freelancer. Answer in clear English, flag uncertainty, and never invent prices or dates.'}
                  />
                  <p className="mt-2 text-xs text-sub dark:text-slate-500">
                    Applied to every chat, before the active skill's and folder's instructions. Leave empty for
                    no default system prompt.
                  </p>
                </div>

                <div className="mt-5">
                  <Note tone="warn">
                    These prompts are sent to your chosen provider as instructions — never put API keys,
                    passwords or client secrets in them. The PII Shield masks message content, not these
                    standing instructions.
                  </Note>
                </div>
                <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald2">
                  <Check size={13} strokeWidth={1.75} /> Saved automatically on this device
                </p>
              </section>
            </div>
          )}
        </div>
      </div>

      {deleteOpen && (
        <Modal title="Delete all local data?" onClose={() => setDeleteOpen(false)}>
          <p className="text-sm text-sub dark:text-slate-400">
            This permanently deletes {s.chats.length} chat{s.chats.length === 1 ? '' : 's'},{' '}
            {s.folders.length} folder{s.folders.length === 1 ? '' : 's'},{' '}
            {s.customSkills.length} custom skill{s.customSkills.length === 1 ? '' : 's'},{' '}
            {s.prompts.length} prompt{s.prompts.length === 1 ? '' : 's'}, all settings and every API key
            stored in this browser. VaultMind has no server copy — this cannot be undone.
          </p>
          <p className="mt-2 text-sm text-sub dark:text-slate-400">
            Tip: export a backup first if there is anything you might want back.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className={btnDanger} disabled={deleting} onClick={() => void handleDeleteAll()}>
              <Trash2 size={15} strokeWidth={1.75} /> {deleting ? 'Deleting…' : 'Yes, delete everything'}
            </button>
            <button className={btnGhost} disabled={deleting} onClick={() => setDeleteOpen(false)}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
