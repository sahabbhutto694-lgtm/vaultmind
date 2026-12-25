import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity, Check, Copy, Eye, KeyRound, LayoutGrid, Lock, LockOpen, Plus, Puzzle,
  RefreshCw, RotateCcw, Search, Settings as SettingsIcon, ShieldCheck, Trash2,
} from 'lucide-react';
import { useStore } from '../store/store';
import {
  PROVIDERS, PROVIDER_ORDER, fetchOpenRouterModels, geminiKeyWarning, formatContext, looksLikeApiKey, API_KEY_AS_MODEL_MESSAGE,
} from '../core/providers/providers';
import {
  Modal, StatusDot, Toggle, btnGhost, btnPrimary, inputCls, labelCls,
} from '../components/ui';
import { ModelLogo, ProviderLogo } from '../components/logos';
import type { ModelParams, ProviderId, Settings } from '../types';

type Tab = 'models' | 'keys' | 'global';

/** Providers listed in the Models tab left column (the rest live in API Keys). */
const MODELS_TAB_PROVIDERS: ProviderId[] = ['openrouter', 'openai', 'anthropic', 'gemini', 'custom'];

const PROVIDER_DISPLAY: Partial<Record<ProviderId, string>> = {
  anthropic: 'Anthropic Claude',
  gemini: 'Google Gemini',
  custom: 'Custom / Ollama',
};
const providerLabel = (p: ProviderId) => PROVIDER_DISPLAY[p] ?? PROVIDERS[p].label;

/**
 * Per-model system-prompt overrides, key = `${provider}:${modelId}`.
 * Kept in localStorage (not in Settings) so the type file stays untouched.
 */
export const MODEL_SYSTEM_KEY = 'vaultmind-model-system';

export function readModelSystemPrompt(modelKey: string): string {
  try {
    const raw = localStorage.getItem(MODEL_SYSTEM_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    return map[modelKey] ?? '';
  } catch {
    return '';
  }
}

function loadModelSystem(): Record<string, string> {
  try {
    const raw = localStorage.getItem(MODEL_SYSTEM_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    return map && typeof map === 'object' ? map : {};
  } catch {
    return {};
  }
}

interface CatalogueModel {
  key: string;
  provider: ProviderId;
  id: string;
  label: string;
  free: boolean;
  pricePer1M?: number;
  promptPer1M?: number;
  completionPer1M?: number;
  contextLength?: number;
  description?: string;
  vision: boolean;
  tools: boolean;
  reasoning: boolean;
  isNew: boolean;
  source: 'built-in' | 'custom' | 'live';
}

function Pill({ children, tone = 'muted' }: { children: React.ReactNode; tone?: 'muted' | 'free' | 'new' | 'on' }) {
  const cls = {
    muted: 'bg-canvas text-sub dark:bg-white/5 dark:text-slate-400',
    free: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    new: 'bg-blue-100 text-cobalt dark:bg-cobalt/15 dark:text-blue-300',
    on: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  }[tone];
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${cls}`}>
      {children}
    </span>
  );
}

function Slider({ label, value, display, min, max, step, onChange, hint }: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  hint?: string;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label className="text-sm font-medium">{label}</label>
        <span className="font-mono text-sm tabular-nums text-sub dark:text-slate-400">{display}</span>
      </div>
      <input
        type="range"
        aria-label={label}
        className="w-full accent-cobalt"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <div className="mt-0.5 flex justify-between font-mono text-[11px] tabular-nums text-sub dark:text-slate-500">
        <span>{min.toLocaleString()}</span>
        <span>{max.toLocaleString()}</span>
      </div>
      {hint && <p className="mt-1 text-xs text-sub dark:text-slate-500">{hint}</p>}
    </div>
  );
}

export default function ModelsView() {
  const s = useStore();
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [tab, setTab] = useState<Tab>(
    tabParam === 'keys' || tabParam === 'global' ? tabParam : 'models',
  );
  // Deep links like #/models?tab=keys (e.g. Chat's missing-key banner).
  useEffect(() => {
    if (tabParam === 'keys' || tabParam === 'global' || tabParam === 'models') setTab(tabParam);
  }, [tabParam]);
  const [providerFilter, setProviderFilter] = useState<'all' | ProviderId>('all');
  const [search, setSearch] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [focusProvider, setFocusProvider] = useState<ProviderId | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [copied, setCopied] = useState(false);
  const [modelSystem, setModelSystem] = useState<Record<string, string>>(loadModelSystem);
  const [testing, setTesting] = useState<Partial<Record<ProviderId, boolean>>>({});
  const [testResult, setTestResult] = useState<Partial<Record<ProviderId, { ok: boolean; msg: string }>>>({});

  // Add-custom-model form
  const [formProvider, setFormProvider] = useState<ProviderId>('openrouter');
  const [formId, setFormId] = useState('');
  const [formLabel, setFormLabel] = useState('');

  const catalogue = useMemo<CatalogueModel[]>(() => {
    const out: CatalogueModel[] = [];
    const seen = new Set<string>();
    const push = (m: CatalogueModel) => {
      if (seen.has(m.key)) return;
      seen.add(m.key);
      out.push(m);
    };
    for (const provider of PROVIDER_ORDER) {
      const discovered = s.discoveredModels[provider] ?? [];
      const sourceModels = discovered.length ? discovered : PROVIDERS[provider].models;
      for (const m of sourceModels) {
        push({
          key: `${provider}:${m.id}`,
          provider,
          id: m.id,
          label: m.label,
          free: Boolean(m.free) || m.id.endsWith(':free'),
          pricePer1M: m.pricePer1M,
          contextLength: m.contextLength,
          description: m.description,
          vision: Boolean(m.vision),
          tools: Boolean(m.tools),
          reasoning: Boolean(m.reasoning),
          isNew: Boolean(m.isNew),
          source: discovered.length ? 'live' : 'built-in',
        });
      }
    }
    for (const m of s.settings.customModelList) {
      push({
        key: `${m.provider}:${m.id}`,
        provider: m.provider,
        id: m.id,
        label: m.label || m.id,
        free: m.id === 'openrouter/free' || m.id.endsWith(':free'),
        vision: false,
        tools: false,
        reasoning: false,
        isNew: false,
        source: 'custom',
      });
    }
    for (const m of s.liveModels) {
      push({
        key: `openrouter:${m.id}`,
        provider: 'openrouter',
        id: m.id,
        label: m.name,
        free: m.free || m.id.endsWith(':free'),
        promptPer1M: m.promptPer1M,
        completionPer1M: m.completionPer1M,
        contextLength: m.contextLength,
        description: m.description,
        vision: Boolean(m.vision),
        tools: Boolean(m.tools),
        reasoning: false,
        isNew: false,
        source: 'live',
      });
    }
    return out;
  }, [s.settings.customModelList, s.liveModels, s.discoveredModels]);

  const disabled = useMemo(() => new Set(s.settings.disabledModels), [s.settings.disabledModels]);
  const isEnabled = (key: string) => !disabled.has(key);

  const counts = useMemo(() => {
    const per = new Map<ProviderId, { enabled: number; total: number }>();
    for (const p of PROVIDER_ORDER) per.set(p, { enabled: 0, total: 0 });
    let enabled = 0;
    for (const m of catalogue) {
      const row = per.get(m.provider)!;
      row.total += 1;
      if (!disabled.has(m.key)) {
        row.enabled += 1;
        enabled += 1;
      }
    }
    return { per, enabled, total: catalogue.length };
  }, [catalogue, disabled]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogue.filter((m) => {
      if (providerFilter !== 'all' && m.provider !== providerFilter) return false;
      if (freeOnly && !m.free) return false;
      if (!q) return true;
      return (
        m.label.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        PROVIDERS[m.provider].label.toLowerCase().includes(q)
      );
    });
  }, [catalogue, providerFilter, search, freeOnly]);

  const selected =
    catalogue.find((m) => m.key === selectedKey) ??
    catalogue.find((m) => m.provider === s.settings.provider && m.id === s.settings.model) ??
    catalogue[0];

  const globalParams: ModelParams = {
    temperature: s.settings.temperature,
    topP: s.settings.topP,
    maxTokens: s.settings.maxTokens,
  };
  const savedParams = selected ? s.settings.modelParams[selected.key] : undefined;
  const [draftParams, setDraftParams] = useState<ModelParams>(globalParams);

  // Reset the parameter draft whenever the inspected model changes.
  useEffect(() => {
    if (!selected) return;
    setDraftParams(
      s.settings.modelParams[selected.key] ?? {
        temperature: s.settings.temperature,
        topP: s.settings.topP,
        maxTokens: s.settings.maxTokens,
      },
    );
    setCopied(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.key]);

  // Focus/highlight the provider a gear button pointed at.
  useEffect(() => {
    if (tab !== 'keys' || !focusProvider) return;
    const el = document.getElementById(`apikey-${focusProvider}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.focus({ preventScroll: true });
  }, [tab, focusProvider]);

  async function fetchLive() {
    setFetching(true);
    try {
      const provider = providerFilter === 'all' ? 'openrouter' : providerFilter;
      if (provider === 'openrouter' && !s.apiKeys.openrouter?.trim()) {
        const models = await fetchOpenRouterModels();
        s.setLiveModels(models);
        s.toast(`Loaded ${models.length} live OpenRouter models.`);
      } else {
        await s.refreshLiveModels(provider, {
          select: s.settings.provider === provider,
        });
      }
    } catch (e) {
      s.toast(e instanceof Error ? e.message : 'Could not fetch live models.');
    } finally {
      setFetching(false);
    }
  }

  const [refreshing, setRefreshing] = useState<Partial<Record<ProviderId, boolean>>>({});
  async function refreshProvider(p: ProviderId) {
    setRefreshing((r) => ({ ...r, [p]: true }));
    try {
      await s.refreshLiveModels(p, { select: s.settings.provider === p });
    } finally {
      setRefreshing((r) => ({ ...r, [p]: false }));
    }
  }

  function submitCustomModel(e: React.FormEvent) {
    e.preventDefault();
    const id = formId.trim();
    if (!id) return;
    if (looksLikeApiKey(id)) { s.toast(API_KEY_AS_MODEL_MESSAGE); return; }
    const label = formLabel.trim() || id;
    s.addCustomModel({ provider: formProvider, id, label });
    s.setSettings({ provider: formProvider, model: id, demoMode: false });
    setSelectedKey(`${formProvider}:${id}`);
    setProviderFilter('all');
    setSearch('');
    setFreeOnly(false);
    setTab('models');
    setAddOpen(false);
    setFormId('');
    setFormLabel('');
    s.toast(`Added ${label} and set it as the default model.`);
  }

  async function copyModelId() {
    if (!selected) return;
    try {
      await navigator.clipboard.writeText(selected.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      s.toast(selected.id);
    }
  }

  function setModelSystemPrompt(key: string, value: string) {
    setModelSystem((prev) => {
      const next = { ...prev };
      if (value.trim()) next[key] = value;
      else delete next[key];
      try { localStorage.setItem(MODEL_SYSTEM_KEY, JSON.stringify(next)); } catch { /* storage full/blocked */ }
      return next;
    });
  }

  /** Ping the provider's models endpoint with the saved key (browser → provider only). */
  async function testConnection(p: ProviderId) {
    const key = (s.apiKeys[p] ?? '').trim();
    setTesting((t) => ({ ...t, [p]: true }));
    setTestResult((r) => ({ ...r, [p]: undefined }));
    try {
      let res: Response;
      if (p === 'anthropic') {
        res = await fetch('https://api.anthropic.com/v1/models', {
          headers: {
            'x-api-key': key,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true',
          },
        });
      } else if (p === 'gemini') {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
      } else if (p === 'openrouter') {
        res = await fetch('https://openrouter.ai/api/v1/auth/key', {
          headers: { Authorization: `Bearer ${key}` },
        });
      } else {
        const base = (p === 'custom' ? s.settings.customBaseUrl : PROVIDERS[p].baseUrl ?? '').replace(/\/$/, '');
        if (!base) throw new Error('No base URL set for this provider.');
        res = await fetch(`${base}/models`, {
          headers: key ? { Authorization: `Bearer ${key}` } : {},
        });
      }
      if (res.ok) {
        setTestResult((r) => ({ ...r, [p]: { ok: true, msg: 'Connection OK — key accepted.' } }));
      } else if (res.status === 401 || res.status === 403) {
        setTestResult((r) => ({ ...r, [p]: { ok: false, msg: `Key rejected (${res.status}). Check the key and try again.` } }));
      } else {
        setTestResult((r) => ({ ...r, [p]: { ok: false, msg: `Provider answered ${res.status}.` } }));
      }
    } catch (e) {
      setTestResult((r) => ({
        ...r,
        [p]: { ok: false, msg: e instanceof Error ? `Could not reach provider: ${e.message}` : 'Could not reach provider.' },
      }));
    } finally {
      setTesting((t) => ({ ...t, [p]: false }));
    }
  }

  function fmtPrice(usdPer1M: number): string {
    if (usdPer1M === 0) return 'Free';
    // GBP is cast in until the Settings currency type grows a 'GBP' member.
    const currency = s.settings.currency as 'EUR' | 'USD' | 'GBP';
    const symbol = currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
    const v = currency === 'EUR' ? usdPer1M * 0.92 : currency === 'GBP' ? usdPer1M * 0.79 : usdPer1M;
    const text = v >= 0.1 ? v.toFixed(2) : v.toFixed(3).replace(/0$/, '');
    return `${symbol}${text}`;
  }

  const cardCls = 'rounded-2xl border border-line bg-white shadow-soft dark:border-white/10 dark:bg-elevated';
  const tabBtn = (active: boolean) =>
    `rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
      active
        ? 'bg-ink text-white dark:bg-white dark:text-ink'
        : 'text-sub hover:bg-canvas hover:text-ink dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white'
    }`;

  const paramsDirty =
    selected != null &&
    JSON.stringify(draftParams) !== JSON.stringify(savedParams ?? globalParams);

  const selectedPricing = !selected
    ? '—'
    : selected.free
      ? '$0 / 1M'
      : selected.promptPer1M != null || selected.completionPer1M != null
        ? `${fmtPrice(selected.promptPer1M ?? 0)} in · ${fmtPrice(selected.completionPer1M ?? 0)} out / 1M`
        : selected.pricePer1M != null
          ? `≈ ${fmtPrice(selected.pricePer1M)} / 1M`
          : 'Pricing —';
  const streamOn = (s.settings as Settings & { stream?: boolean }).stream ?? true;

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Models</h1>
          <p className="mt-1 text-sm text-sub dark:text-slate-400">
            Manage models, API connections, and default parameters
          </p>
        </div>
        <button
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-soft hover:bg-blue-700"
          onClick={() => setAddOpen(true)}
        >
          <Plus size={16} strokeWidth={2} /> Add custom model
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="mt-5 inline-flex flex-wrap gap-1 rounded-full border border-line bg-white p-1 dark:border-white/10 dark:bg-elevated">
        <button className={tabBtn(tab === 'models')} onClick={() => setTab('models')}>Models</button>
        <button className={tabBtn(tab === 'keys')} onClick={() => setTab('keys')}>API Keys</button>
        <button className={tabBtn(tab === 'global')} onClick={() => setTab('global')}>Global Settings</button>
      </div>

      {tab === 'models' && (
        <div className="mt-4 grid items-start gap-4 overflow-x-hidden lg:grid-cols-[220px_minmax(260px,1fr)_minmax(280px,330px)]">
          {/* Left: providers */}
          <aside className={`${cardCls} min-w-0 p-2`}>
            <button
              onClick={() => setProviderFilter('all')}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm ${
                providerFilter === 'all'
                  ? 'bg-canvas font-medium dark:bg-white/5'
                  : 'hover:bg-canvas dark:hover:bg-white/5'
              }`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-canvas text-sub ring-1 ring-black/5 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10">
                <LayoutGrid size={15} strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block whitespace-nowrap">All models</span>
                <span className="block whitespace-nowrap text-xs tabular-nums text-sub dark:text-slate-500">
                  {counts.enabled}/{counts.total} enabled
                </span>
              </span>
            </button>
            <div className="my-1.5 border-t border-line dark:border-white/10" />
            {MODELS_TAB_PROVIDERS.map((p) => {
              const c = counts.per.get(p)!;
              const hasKey = Boolean(s.apiKeys[p]?.trim());
              const connected = hasKey || p === 'custom' || c.enabled > 0;
              return (
                <div
                  key={p}
                  role="button"
                  tabIndex={0}
                  onClick={() => setProviderFilter(p)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setProviderFilter(p); } }}
                  className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm ${
                    providerFilter === p
                      ? 'bg-canvas font-medium dark:bg-white/5'
                      : 'hover:bg-canvas dark:hover:bg-white/5'
                  }`}
                >
                  <ProviderLogo provider={p} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block whitespace-nowrap">{providerLabel(p)}</span>
                    <span className="block whitespace-nowrap text-xs tabular-nums text-sub dark:text-slate-500">
                      {c.enabled}/{c.total} enabled
                    </span>
                  </span>
                  <StatusDot on={connected} />
                  {(hasKey || p === 'custom' || p === 'openrouter') && (
                    <button
                      aria-label={`Refresh models for ${providerLabel(p)}`}
                      title="Refresh models"
                      disabled={refreshing[p]}
                      className="shrink-0 rounded-lg p-1.5 text-sub hover:bg-white hover:text-ink disabled:opacity-50 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                      onClick={(e) => { e.stopPropagation(); void refreshProvider(p); }}
                    >
                      <RefreshCw size={15} strokeWidth={1.75} className={refreshing[p] ? 'animate-spin' : ''} />
                    </button>
                  )}
                  <button
                    aria-label={`API key settings for ${providerLabel(p)}`}
                    title={`API key settings for ${providerLabel(p)}`}
                    className="shrink-0 rounded-lg p-1.5 text-sub hover:bg-white hover:text-ink dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFocusProvider(p);
                      setTab('keys');
                    }}
                  >
                    <SettingsIcon size={15} strokeWidth={1.75} />
                  </button>
                </div>
              );
            })}
          </aside>

          {/* Middle: catalogue */}
          <section className={`${cardCls} min-w-0 p-3`}>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search
                  size={15}
                  strokeWidth={1.75}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sub dark:text-slate-500"
                />
                <input
                  className={`${inputCls} pl-9`}
                  placeholder="Search models…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-2 text-sm font-medium">
                <Toggle on={freeOnly} label="Free Only" onChange={setFreeOnly} />
                Free Only
                <span className="font-mono text-[11px] font-normal text-sub dark:text-slate-500">:free</span>
              </span>
              <button className={`${btnGhost} ml-auto`} onClick={() => void fetchLive()} disabled={fetching}>
                <RefreshCw size={15} strokeWidth={1.75} className={fetching ? 'animate-spin' : ''} />
                {fetching ? 'Fetching…' : 'Fetch Live Models'}
              </button>
            </div>
            <p className="mt-2.5 px-1 text-xs tabular-nums text-sub dark:text-slate-500">
              Showing {filtered.length} of {catalogue.length} models
              {Object.values(s.discoveredModels).reduce((n, rows) => n + (rows?.length ?? 0), 0) > 0 && ` · ${Object.values(s.discoveredModels).reduce((n, rows) => n + (rows?.length ?? 0), 0)} live-discovered`}
            </p>

            <div className="mt-2 max-h-[68vh] space-y-1 overflow-y-auto pr-0.5">
              {filtered.map((m) => {
                const enabled = isEnabled(m.key);
                const isSelected = selected?.key === m.key;
                const isDefault = s.settings.provider === m.provider && s.settings.model === m.id;
                return (
                  <div
                    key={m.key}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedKey(m.key)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedKey(m.key); } }}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 ${
                      isSelected
                        ? 'border-cobalt bg-blue-50/60 dark:bg-cobalt/10'
                        : 'border-transparent hover:bg-canvas dark:hover:bg-white/5'
                    } ${enabled ? '' : 'opacity-60'}`}
                  >
                    <ModelLogo provider={m.provider} modelId={m.id} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{m.label}</span>
                      {(m.free || m.isNew || isDefault) && (
                        <span className="mt-1 flex flex-wrap items-center gap-1.5">
                          {m.free && <Pill tone="free">FREE</Pill>}
                          {m.isNew && <Pill tone="new">New</Pill>}
                          {isDefault && <Pill tone="on">DEFAULT</Pill>}
                        </span>
                      )}
                      <span className="mt-0.5 block truncate font-mono text-[11px] text-sub dark:text-slate-500">
                        {providerLabel(m.provider)} · {m.id}
                      </span>
                    </span>
                    <span className="hidden shrink-0 font-mono text-xs tabular-nums text-sub dark:text-slate-400 sm:block">
                      {formatContext(m.contextLength)}
                    </span>
                    {m.tools && (
                      <span title="Supports plugins / tools" className="shrink-0 text-sub dark:text-slate-400">
                        <Puzzle size={15} strokeWidth={1.75} />
                      </span>
                    )}
                    {m.vision && (
                      <span title="Vision capable" className="shrink-0 text-sub dark:text-slate-400">
                        <Eye size={15} strokeWidth={1.75} />
                      </span>
                    )}
                    <Toggle
                      on={enabled}
                      label={`${enabled ? 'Disable' : 'Enable'} ${m.label}`}
                      onChange={() => s.toggleModelEnabled(m.key)}
                    />
                  </div>
                );
              })}
              {filtered.length === 0 && (
                <div className="px-3 py-10 text-center">
                  <p className="text-sm text-sub dark:text-slate-400">No models match your filters.</p>
                  <button
                    className={`${btnGhost} mt-3`}
                    onClick={() => { setSearch(''); setFreeOnly(false); setProviderFilter('all'); }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Right: inspector */}
          <aside className={`${cardCls} min-w-0 p-4`}>
            {selected ? (
              <>
                <div className="flex items-start gap-3">
                  <ModelLogo provider={selected.provider} modelId={selected.id} size={32} />
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-base font-semibold leading-snug tracking-tight">
                      {selected.label}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Pill>{providerLabel(selected.provider).toUpperCase()}</Pill>
                      {selected.free && <Pill tone="free">FREE</Pill>}
                      {selected.isNew && <Pill tone="new">New</Pill>}
                      {selected.source === 'custom' && <Pill>Custom</Pill>}
                      {selected.source === 'live' && <Pill>Live</Pill>}
                      <Pill>{selected.contextLength ? `${formatContext(selected.contextLength)} CONTEXT` : 'CONTEXT —'}</Pill>
                      {!selected.free && <Pill>{selectedPricing}</Pill>}
                    </div>
                  </div>
                </div>

                {s.settings.provider === selected.provider && s.settings.model === selected.id ? (
                  <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <Check size={15} strokeWidth={1.75} /> Default model
                  </p>
                ) : (
                  <button
                    className={`${btnPrimary} mt-3 w-full`}
                    onClick={() => {
                      s.setSettings({ provider: selected.provider, model: selected.id, demoMode: false });
                      s.toast(`${selected.label} is now the default model.`);
                    }}
                  >
                    Set as Default
                  </button>
                )}

                <div className="mt-4">
                    <p className="text-sm leading-relaxed text-sub dark:text-slate-400">
                      {selected.description || 'No description available for this model.'}
                    </p>

                    <dl className="mt-4 space-y-3 text-sm">
                      <div>
                        <dt className={labelCls}>Model ID</dt>
                        <dd className="flex items-center gap-2">
                          <code className="min-w-0 flex-1 break-all rounded-lg bg-canvas px-2.5 py-1.5 font-mono text-xs dark:bg-surface">
                            {selected.id}
                          </code>
                          <button
                            aria-label="Copy model ID"
                            title="Copy model ID"
                            className="shrink-0 rounded-lg border border-line p-2 text-sub hover:bg-canvas hover:text-ink dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
                            onClick={() => void copyModelId()}
                          >
                            {copied
                              ? <Check size={14} strokeWidth={1.75} className="text-emerald2" />
                              : <Copy size={14} strokeWidth={1.75} />}
                          </button>
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <dt className="text-sub dark:text-slate-400">Provider</dt>
                        <dd className="font-medium">{providerLabel(selected.provider)}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <dt className="text-sub dark:text-slate-400">Context</dt>
                        <dd className="font-mono tabular-nums">
                          {selected.contextLength
                            ? `${formatContext(selected.contextLength)} (${selected.contextLength.toLocaleString()} tokens)`
                            : '—'}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <dt className="text-sub dark:text-slate-400">Pricing / 1M tokens</dt>
                        <dd className="text-right font-mono tabular-nums">{selectedPricing}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <dt className="text-sub dark:text-slate-400">Status</dt>
                        <dd className="flex items-center gap-1.5 font-medium">
                          <StatusDot on={isEnabled(selected.key)} />
                          {isEnabled(selected.key) ? 'Enabled' : 'Disabled'}
                        </dd>
                      </div>
                    </dl>

                    <p className={`${labelCls} mt-5`}>Capabilities</p>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { name: 'Plugins', on: selected.tools },
                        { name: 'Vision', on: selected.vision },
                        { name: 'Streaming', on: true },
                        { name: 'Reasoning', on: selected.reasoning },
                        { name: 'PII Shield Compatible', on: true },
                      ].map((cap) => (
                        <span
                          key={cap.name}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                            cap.on
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'bg-canvas text-sub line-through opacity-70 dark:bg-white/5 dark:text-slate-500'
                          }`}
                        >
                          {cap.on && <Check size={12} strokeWidth={1.75} />}
                          {cap.name}
                        </span>
                      ))}
                    </div>

                    {selected.source === 'custom' && (
                      <button
                        className="mt-5 inline-flex items-center gap-2 rounded-xl border border-red-200 px-3.5 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:border-red-500/20 dark:hover:bg-red-500/10"
                        onClick={() => {
                          s.removeCustomModel(selected.provider, selected.id);
                          setSelectedKey(null);
                          s.toast(`Removed custom model ${selected.label}.`);
                        }}
                      >
                        <Trash2 size={15} strokeWidth={1.75} /> Remove custom model
                      </button>
                    )}
                </div>

                <div className="mt-6 space-y-5 border-t border-line pt-5 dark:border-white/10">
                    <div>
                      <h3 className="text-sm font-semibold tracking-tight">Parameters</h3>
                      <p className="mt-1 text-xs text-sub dark:text-slate-500">
                      {savedParams
                        ? 'This model has its own parameter override.'
                        : 'Using the global defaults — saving creates an override for this model only.'}
                      </p>
                    </div>
                    <Slider
                      label="Temperature"
                      value={draftParams.temperature}
                      display={draftParams.temperature.toFixed(2)}
                      min={0}
                      max={2}
                      step={0.01}
                      onChange={(v) => setDraftParams((d) => ({ ...d, temperature: v }))}
                    />
                    <Slider
                      label="Top-P"
                      value={draftParams.topP}
                      display={draftParams.topP.toFixed(2)}
                      min={0}
                      max={1}
                      step={0.01}
                      onChange={(v) => setDraftParams((d) => ({ ...d, topP: v }))}
                    />
                    <Slider
                      label="Max Tokens"
                      value={draftParams.maxTokens}
                      display={draftParams.maxTokens.toLocaleString()}
                      min={256}
                      max={32768}
                      step={256}
                      onChange={(v) => setDraftParams((d) => ({ ...d, maxTokens: v }))}
                    />
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        className={btnPrimary}
                        disabled={!paramsDirty}
                        onClick={() => {
                          s.setModelParams(selected.key, draftParams);
                          s.toast(`Parameters saved for ${selected.label}.`);
                        }}
                      >
                        Save parameters
                      </button>
                      <button
                        className={btnGhost}
                        onClick={() => {
                          setDraftParams(globalParams);
                          s.setModelParams(selected.key, globalParams);
                          s.toast(`${selected.label} reset to global parameters.`);
                        }}
                      >
                        <RotateCcw size={15} strokeWidth={1.75} /> Reset to global
                      </button>
                    </div>
                    {paramsDirty && (
                      <p className="text-xs text-amber-700 dark:text-amber-400">Unsaved changes.</p>
                    )}
                    <div>
                      <label className={labelCls} htmlFor="model-system-prompt">
                        System Prompt override
                      </label>
                      <textarea
                        id="model-system-prompt"
                        className={`${inputCls} min-h-[96px] resize-y`}
                        rows={4}
                        placeholder="Leave empty to use the global system prompt…"
                        value={modelSystem[selected.key] ?? ''}
                        onChange={(e) => setModelSystemPrompt(selected.key, e.target.value)}
                      />
                      <p className="mt-1.5 text-xs text-sub dark:text-slate-500">
                        Only for {selected.label}. Saved in this browser
                        (<span className="font-mono">{MODEL_SYSTEM_KEY}</span>); empty = global system prompt.
                      </p>
                    </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-sub dark:text-slate-400">Select a model to inspect it.</p>
            )}
          </aside>
        </div>
      )}

      {tab === 'keys' && (
        <div className="mt-4 max-w-4xl">
          <p className="flex items-start gap-2 rounded-2xl border border-line bg-white p-4 text-sm text-sub shadow-soft dark:border-white/10 dark:bg-elevated dark:text-slate-400">
            <ShieldCheck size={17} strokeWidth={1.75} className="mt-0.5 shrink-0 text-emerald2" />
            <span>
              Bring your own key. Keys are stored only in this browser and sent only to the provider
              you choose — never to VaultMind, because VaultMind has no server.
            </span>
          </p>

          {s.vaultLocked && (
            <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              Vault is locked. Enter your passphrase below to unlock your encrypted keys for this session.
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {PROVIDER_ORDER.map((p) => (
              <section
                key={p}
                className={`${cardCls} p-4 ${focusProvider === p ? 'ring-2 ring-cobalt' : ''}`}
              >
                <div className="flex items-center gap-2.5">
                  <ProviderLogo provider={p} size={32} />
                  <h2 className="min-w-0 flex-1 truncate font-medium tracking-tight">{providerLabel(p)}</h2>
                  <StatusDot on={Boolean(s.apiKeys[p]?.trim()) || p === 'custom'} />
                </div>
                <div className="mt-3">
                  <label className={labelCls} htmlFor={`apikey-${p}`}>{providerLabel(p)} key</label>
                  <input
                    id={`apikey-${p}`}
                    type="password"
                    autoComplete="off"
                    disabled={s.vaultLocked}
                    className={`${inputCls} font-mono disabled:opacity-50`}
                    placeholder={s.vaultLocked ? 'Unlock the vault to view or edit' : PROVIDERS[p].keyHint}
                    value={s.apiKeys[p] ?? ''}
                    onChange={(e) => void s.setApiKey(p, e.target.value)}
                  />
                  <p className="mt-1.5 font-mono text-[11px] text-sub dark:text-slate-500">
                    {PROVIDERS[p].keyHint}
                  </p>
                  {p === 'gemini' && geminiKeyWarning(s.apiKeys[p] ?? '') && (
                    <p role="alert" className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                      {geminiKeyWarning(s.apiKeys[p] ?? '')}
                    </p>
                  )}
                </div>
                {p === 'custom' && (
                  <div className="mt-3">
                    <label className={labelCls} htmlFor="custom-base-url">Custom base URL</label>
                    <input
                      id="custom-base-url"
                      className={`${inputCls} font-mono`}
                      placeholder="http://localhost:11434/v1"
                      value={s.settings.customBaseUrl}
                      onChange={(e) => s.setSettings({ customBaseUrl: e.target.value })}
                    />
                    <p className="mt-1.5 text-[11px] text-sub dark:text-slate-500">
                      OpenAI-compatible endpoint, e.g. a local Ollama server.
                    </p>
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    className={btnGhost}
                    disabled={s.vaultLocked || testing[p] || (p !== 'custom' && !s.apiKeys[p]?.trim())}
                    onClick={() => void testConnection(p)}
                  >
                    <Activity size={15} strokeWidth={1.75} className={testing[p] ? 'animate-pulse' : ''} />
                    {testing[p] ? 'Testing…' : 'Test connection'}
                  </button>
                  {testResult[p] && (
                    <span
                      role="status"
                      className={`flex items-center gap-1.5 text-xs font-medium ${
                        testResult[p]!.ok
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {testResult[p]!.ok && <Check size={13} strokeWidth={2} />}
                      {testResult[p]!.msg}
                    </span>
                  )}
                </div>
              </section>
            ))}
          </div>

          <section className={`${cardCls} mt-4 p-5`}>
            <h2 className="flex items-center gap-2 font-medium tracking-tight">
              <KeyRound size={17} strokeWidth={1.75} className="text-cobalt" /> Vault passphrase
            </h2>
            {!s.encryptedKeys && (
              <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
                No vault passphrase set: keys are stored in this browser's IndexedDB in plain form.
                Set a passphrase below to encrypt them with AES-256-GCM.
              </p>
            )}
            <div className="mt-3">
              <label className={labelCls}>Passphrase (AES-256-GCM + PBKDF2, 250k iterations)</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="password"
                  autoComplete="new-password"
                  className={inputCls}
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Passphrase"
                />
                {s.vaultLocked ? (
                  <button
                    className={btnPrimary}
                    disabled={!passphrase}
                    onClick={async () => {
                      const ok = await s.unlockVault(passphrase);
                      s.toast(ok ? 'Vault unlocked for this session.' : 'Wrong passphrase.');
                      if (ok) setPassphrase('');
                    }}
                  >
                    <LockOpen size={15} strokeWidth={1.75} /> Unlock
                  </button>
                ) : (
                  <button
                    className={btnPrimary}
                    disabled={passphrase.length < 8}
                    onClick={async () => {
                      await s.setVaultPassphrase(passphrase);
                      setPassphrase('');
                      s.toast('Keys encrypted with your passphrase.');
                    }}
                  >
                    <Lock size={15} strokeWidth={1.75} /> Encrypt keys
                  </button>
                )}
                {s.encryptedKeys && !s.vaultLocked && (
                  <button
                    className={btnGhost}
                    onClick={() => { s.lockVault(); s.toast('Vault locked.'); }}
                  >
                    <Lock size={15} strokeWidth={1.75} /> Lock now
                  </button>
                )}
              </div>
              <p className="mt-2 text-xs text-sub dark:text-slate-500">
                Minimum 8 characters. If you forget the passphrase, encrypted keys cannot be
                recovered — that is the point. Keys never leave this browser.
              </p>
            </div>
          </section>
        </div>
      )}

      {tab === 'global' && (
        <div className="mt-4 max-w-3xl space-y-4">
          <section className={`${cardCls} p-5`}>
            <h2 className="font-medium tracking-tight">Default model</h2>
            <div className="mt-3 flex items-center gap-3">
              <ModelLogo provider={s.settings.provider} modelId={s.settings.model} size={32} />
              <div className="min-w-0 flex-1">
                <label className={labelCls} htmlFor="default-model">Model for new chats</label>
                <select
                  id="default-model"
                  className={inputCls}
                  value={`${s.settings.provider}:${s.settings.model}`}
                  onChange={(e) => {
                    const [provider, ...rest] = e.target.value.split(':');
                    s.setSettings({ provider: provider as ProviderId, model: rest.join(':') });
                  }}
                >
                  {!catalogue.some((m) => m.key === `${s.settings.provider}:${s.settings.model}`) && (
                    <option value={`${s.settings.provider}:${s.settings.model}`}>
                      {providerLabel(s.settings.provider)} · {s.settings.model}
                    </option>
                  )}
                  {catalogue.map((m) => (
                    <option key={m.key} value={m.key}>
                      {providerLabel(m.provider)} · {m.label}{m.free ? ' — FREE' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Demo mode</p>
                  <p className="text-xs text-sub dark:text-slate-500">
                    Simulated replies, no API key needed. Turn off to use your real models.
                  </p>
                </div>
                <Toggle
                  on={s.settings.demoMode}
                  label="Demo mode"
                  onChange={(v) => s.setSettings({ demoMode: v })}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Stream responses</p>
                  <p className="text-xs text-sub dark:text-slate-500">
                    Show tokens as they arrive instead of waiting for the full reply.
                  </p>
                </div>
                <Toggle
                  on={streamOn}
                  label="Stream responses"
                  onChange={(v) =>
                    s.setSettings({ stream: v } as Partial<Settings> & { stream: boolean })}
                />
              </div>
            </div>
          </section>

          <section className={`${cardCls} p-5`}>
            <h2 className="font-medium tracking-tight">Generation defaults</h2>
            <p className="mt-1 text-sm text-sub dark:text-slate-400">
              Applied to every model that does not have its own parameter override. Changes save immediately.
            </p>
            <div className="mt-5 space-y-5">
              <Slider
                label="Temperature"
                value={s.settings.temperature}
                display={s.settings.temperature.toFixed(2)}
                min={0}
                max={2}
                step={0.01}
                onChange={(v) => s.setSettings({ temperature: v })}
                hint="Lower is more focused, higher is more creative."
              />
              <Slider
                label="Top-P"
                value={s.settings.topP}
                display={s.settings.topP.toFixed(2)}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => s.setSettings({ topP: v })}
                hint="Nucleus sampling cutoff for the token pool."
              />
              <Slider
                label="Max Tokens"
                value={s.settings.maxTokens}
                display={s.settings.maxTokens.toLocaleString()}
                min={256}
                max={32768}
                step={256}
                onChange={(v) => s.setSettings({ maxTokens: v })}
                hint="Maximum length of each reply."
              />
            </div>
          </section>

          <section className={`${cardCls} p-5`}>
            <label className={labelCls} htmlFor="system-prompt">System prompt</label>
            <textarea
              id="system-prompt"
              className={`${inputCls} min-h-[120px] resize-y`}
              rows={5}
              placeholder="Default system instruction sent with your chats…"
              value={s.settings.systemPrompt}
              onChange={(e) => s.setSettings({ systemPrompt: e.target.value })}
            />
            <p className="mt-2 text-xs text-sub dark:text-slate-500">
              Stored only in this browser and sent only to the provider you choose.
            </p>
          </section>

          <section className={`${cardCls} p-5`}>
            <label className={labelCls} htmlFor="currency">Cost display currency</label>
            <select
              id="currency"
              className={`${inputCls} max-w-xs`}
              value={s.settings.currency}
              onChange={(e) =>
                // GBP cast in until the Settings currency type grows a 'GBP' member.
                s.setSettings({ currency: e.target.value as 'EUR' | 'USD' | 'GBP' } as Partial<Settings>)}
            >
              <option value="EUR">€ EUR</option>
              <option value="USD">$ USD</option>
              <option value="GBP">£ GBP</option>
            </select>
            <p className="mt-2 text-xs text-sub dark:text-slate-500">
              Used for model pricing and cost estimates.
            </p>
          </section>
        </div>
      )}

      {addOpen && (
        <Modal title="Add Custom Model" onClose={() => setAddOpen(false)}>
          <form onSubmit={submitCustomModel} className="space-y-4">
            <div>
              <label className={labelCls} htmlFor="custom-provider">Provider</label>
              <select
                id="custom-provider"
                className={inputCls}
                value={formProvider}
                onChange={(e) => setFormProvider(e.target.value as ProviderId)}
              >
                {PROVIDER_ORDER.map((p) => (
                  <option key={p} value={p}>{PROVIDERS[p].label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="custom-model-id">Model ID</label>
              <input
                id="custom-model-id"
                name="vaultmind-custom-model-id"
                autoComplete="off"
                className={`${inputCls} font-mono`}
                placeholder="e.g. meta-llama/llama-3.3-70b-instruct:free"
                value={formId}
                onChange={(e) => setFormId(e.target.value)}
                autoFocus
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="custom-model-label">Label</label>
              <input
                id="custom-model-label"
                className={inputCls}
                placeholder="Display name (optional)"
                value={formLabel}
                onChange={(e) => setFormLabel(e.target.value)}
              />
            </div>
            <p className="text-xs text-sub dark:text-slate-500">
              The new model is added to the catalogue and set as your default model.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setAddOpen(false)}>
                Cancel
              </button>
              <button type="submit" className={btnPrimary} disabled={!formId.trim()}>
                <Plus size={15} strokeWidth={1.75} /> Add model
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
