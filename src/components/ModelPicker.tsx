import { useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { useStore } from '../store/store';
import { PROVIDERS, fetchOpenRouterModels, looksLikeApiKey, API_KEY_AS_MODEL_MESSAGE } from '../core/providers/providers';
import { btnGhost, inputCls, labelCls } from './ui';
import { ModelLogo, ProviderLogo } from './logos';
import type { ProviderId } from '../types';

const fmt = (n: number) => (n === 0 ? '$0' : `$${n.toFixed(n < 1 ? 3 : 2)}`);

/** Provider + model selection with live OpenRouter catalogue and custom model IDs. */
export default function ModelPicker({ compact = false, onPick }: { compact?: boolean; onPick?: () => void }) {
  const s = useStore();
  const [query, setQuery] = useState('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [customId, setCustomId] = useState(s.settings.customModels[s.settings.provider] ?? '');

  const live = useMemo(() => {
    const q = query.trim().toLowerCase();
    return s.liveModels
      .filter((m) => (!freeOnly || m.free) && (!q || m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)))
      .slice(0, 60);
  }, [s.liveModels, query, freeOnly]);

  async function fetchLive() {
    setFetching(true);
    try {
      const models = await fetchOpenRouterModels();
      s.setLiveModels(models);
      s.toast(`Loaded ${models.length} live OpenRouter models (${models.filter((m) => m.free).length} free).`);
    } catch (e) {
      s.toast(e instanceof Error ? e.message : 'Could not fetch live models.');
    } finally {
      setFetching(false);
    }
  }

  function pick(provider: ProviderId, model: string) {
    s.setSettings({ provider, model, demoMode: false });
    onPick?.();
  }

  return (
    <div className="space-y-3">
      <div className={`grid gap-3 ${compact ? '' : 'sm:grid-cols-2'}`}>
        <div>
          <label className={labelCls}>Provider</label>
          <div className="flex items-center gap-2.5">
            <ProviderLogo provider={s.settings.provider} size={32} />
            <select className={`${inputCls} min-w-0 flex-1`} value={s.settings.provider}
            onChange={(e) => {
              const provider = e.target.value as ProviderId;
              setCustomId(s.settings.customModels[provider] ?? '');
              s.setSettings({ provider, model: s.settings.customModels[provider] || PROVIDERS[provider].models[0].id });
            }}>
              {(Object.keys(PROVIDERS) as ProviderId[]).map((p) => (
                <option key={p} value={p}>{PROVIDERS[p].label}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className={labelCls}>Model</label>
          <div className="flex items-center gap-2.5">
            <ModelLogo provider={s.settings.provider} modelId={s.settings.model} size={32} />
            <select className={`${inputCls} min-w-0 flex-1`} value={s.settings.model}
            onChange={(e) => s.setSettings({ model: e.target.value })}>
            {!PROVIDERS[s.settings.provider].models.some((m) => m.id === s.settings.model) &&
              !s.settings.customModelList.some((m) => m.provider === s.settings.provider && m.id === s.settings.model) && (
              <option value={s.settings.model}>{s.settings.model}</option>
            )}
            {PROVIDERS[s.settings.provider].models
              .filter((m) => !s.settings.disabledModels.includes(`${s.settings.provider}:${m.id}`) || m.id === s.settings.model)
              .map((m) => (
              <option key={m.id} value={m.id}>{m.label}{m.free ? ' — $0' : ''}</option>
            ))}
            {s.settings.customModelList
              .filter((m) => m.provider === s.settings.provider &&
                (!s.settings.disabledModels.includes(`${m.provider}:${m.id}`) || m.id === s.settings.model))
              .map((m) => (
                <option key={m.id} value={m.id}>{m.label} (custom)</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div>
        <label className={labelCls}>Custom Model ID ({PROVIDERS[s.settings.provider].label})</label>
        <div className="flex gap-2">
          <input className={`${inputCls} font-mono`} value={customId} onChange={(e) => setCustomId(e.target.value)}
            autoComplete="off" name="vaultmind-custom-model-id"
            placeholder="Type any newly released model ID…" />
          <button className={btnGhost} disabled={!customId.trim()} onClick={() => {
            const id = customId.trim();
            if (looksLikeApiKey(id)) { s.toast(API_KEY_AS_MODEL_MESSAGE); return; }
            s.addCustomModel({ provider: s.settings.provider, id, label: id });
            s.setSettings({
              model: id,
              customModels: { ...s.settings.customModels, [s.settings.provider]: id },
            });
            s.toast(`Custom model set: ${id}`);
            onPick?.();
          }}>Use</button>
        </div>
      </div>

      <div className="rounded-2xl border border-line p-3 dark:border-white/10">
        <div className="flex flex-wrap items-center gap-2">
          <button className={btnGhost} disabled={fetching} onClick={() => void fetchLive()}>
            <RefreshCw size={15} strokeWidth={1.75} className={fetching ? 'animate-spin' : ''} />
            {fetching ? 'Fetching…' : 'Fetch Live Models'}
          </button>
          <span className="text-xs text-sub dark:text-slate-500">OpenRouter public catalogue, no key needed</span>
          <label className="ml-auto flex items-center gap-1.5 text-xs font-medium">
            <input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} />
            Free Only (:free)
          </label>
        </div>
        {s.liveModels.length > 0 && (
          <>
            <div className="relative mt-3">
              <Search size={14} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-sub" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search live models…"
                className="w-full rounded-xl border border-line bg-canvas py-2 pl-8 pr-3 text-sm outline-none focus:border-cobalt dark:border-white/10 dark:bg-surface" />
            </div>
            <div className="mt-2 max-h-64 space-y-1 overflow-y-auto">
              {live.map((m) => (
                <button key={m.id} onClick={() => pick('openrouter', m.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-canvas dark:hover:bg-surface ${s.settings.provider === 'openrouter' && s.settings.model === m.id ? 'bg-cobalt/10' : ''}`}>
                  <ModelLogo provider="openrouter" modelId={m.id} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{m.name}</span>
                    <span className="block truncate font-mono text-[11px] text-sub dark:text-slate-500">{m.id}</span>
                  </span>
                  {m.free
                    ? <span className="shrink-0 rounded-full bg-emerald2/10 px-2 py-0.5 text-[11px] font-semibold text-emerald2">FREE</span>
                    : <span className="shrink-0 font-mono text-[11px] tabular-nums text-sub dark:text-slate-400">
                        {fmt(m.promptPer1M)} / {fmt(m.completionPer1M)} per 1M
                      </span>}
                </button>
              ))}
              {live.length === 0 && <p className="px-3 py-2 text-sm text-sub">No models match.</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
