import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, KeyRound, Loader2, X } from 'lucide-react';
import { useStore } from '../store/store';
import { PROVIDERS, PROVIDER_ORDER, geminiKeyWarning, bestLiveModel, verifyApiKey, connectErrorMessage, ProviderHttpError } from '../core/providers/providers';
import { btnPrimary, btnGhost, inputCls } from './ui';
import { ModelLogo, ProviderLogo } from './logos';
import type { ProviderId } from '../types';

const KEY_LINKS: Partial<Record<ProviderId, { url: string; label: string }>> = {
  openrouter: { url: 'https://openrouter.ai/keys', label: 'Get free key' },
  gemini: { url: 'https://aistudio.google.com/apikey', label: 'Get free key' },
  openai: { url: 'https://platform.openai.com/api-keys', label: 'Get API key' },
  anthropic: { url: 'https://console.anthropic.com/settings/keys', label: 'Get API key' },
  deepseek: { url: 'https://platform.deepseek.com/api_keys', label: 'Get API key' },
  mistral: { url: 'https://console.mistral.ai/api-keys', label: 'Get API key' },
  groq: { url: 'https://console.groq.com/keys', label: 'Get API key' },
};

const KEY_PLACEHOLDERS: Partial<Record<ProviderId, string>> = {
  gemini: 'Paste Google AI Studio key (AIza...)',
  openrouter: 'Paste OpenRouter key (sk-or-...)',
  openai: 'Paste OpenAI key (sk-...)',
  anthropic: 'Paste Anthropic key (sk-ant-...)',
  deepseek: 'Paste DeepSeek key (sk-...)',
  mistral: 'Paste Mistral API key',
  groq: 'Paste Groq key (gsk_...)',
};

interface Pending { provider: ProviderId; model: string; label: string }

/**
 * Clean 1-click Chat model list grouped by provider. Advanced management
 * (custom IDs, live catalogue) lives in #/models only. Clicking a model
 * whose provider has a key selects it at once; otherwise a tiny connect
 * modal asks for the key right here.
 */
export default function ModelPicker({ onPick, onFocusInput, onCloseList }: {
  compact?: boolean;
  onPick?: () => void;
  onFocusInput?: () => void;
  /** Close the picker dropdown before the connect modal opens. */
  onCloseList?: () => void;
}) {
  const s = useStore();
  const [pending, setPending] = useState<Pending | null>(null);
  const [key, setKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const keyRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (pending) keyRef.current?.focus(); }, [pending]);

  // Escape closes the connect modal (the picker dropdown has its own
  // Escape handler in ChatView).
  useEffect(() => {
    if (!pending) return;
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) setPending(null); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [pending, saving]);

  const hasKey = (p: ProviderId) => p === 'custom' || Boolean(s.apiKeys[p]?.trim());

  function select(provider: ProviderId, model: string) {
    s.setSettings({ provider, model, demoMode: false });
    onPick?.();
    onFocusInput?.();
  }

  function clickModel(provider: ProviderId, model: string, label: string) {
    if (hasKey(provider)) select(provider, model);
    else { onCloseList?.(); setKey(''); setError(''); setPending({ provider, model, label }); }
  }

  async function connect() {
    if (!pending || !key.trim() || saving) return;
    const { provider, model, label } = pending;
    // Wrong-format token (e.g. AQ. for Gemini): keep the modal open.
    const formatWarning = provider === 'gemini' ? geminiKeyWarning(key) : null;
    if (formatWarning) { setError(formatWarning); return; }
    setSaving(true);
    setError('');
    try {
      // Live-verify first: a rejected key never gets saved and the modal
      // stays open with a plain-English error under the input.
      const live = await verifyApiKey(provider, key.trim(), s.settings.customBaseUrl);
      await s.setApiKey(provider, key.trim(), { discover: 'now', preferredModel: model });
      setPending(null);
      setKey('');
      const chosen = !live.length || live.some((m) => m.id === model)
        ? { id: model, label }
        : (bestLiveModel(provider, live) ?? { id: model, label });
      select(provider, chosen.id);
      s.toast(`${PROVIDERS[provider].label} connected — chat live with ${chosen.label}.`);
    } catch (e) {
      const status = e instanceof ProviderHttpError ? e.status : 0;
      setError(connectErrorMessage(provider, status));
    } finally {
      setSaving(false);
    }
  }

  const warning = pending?.provider === 'gemini' ? geminiKeyWarning(key) : null;

  return (
    <>
      <div className="max-h-[min(65vh,520px)] space-y-4 overflow-y-auto pr-1">
        {PROVIDER_ORDER.map((p) => {
          const connected = hasKey(p);
          const discovered = s.discoveredModels[p] ?? [];
          const baseModels = discovered.length
            ? (p === 'openrouter'
              ? [...discovered.filter((m) => m.free), ...discovered.filter((m) => !m.free)].slice(0, 80)
              : discovered)
            : PROVIDERS[p].models;
          const models = [
            ...baseModels.filter(
              (m) => !s.settings.disabledModels.includes(`${p}:${m.id}`)
                || (s.settings.provider === p && s.settings.model === m.id)),
            ...s.settings.customModelList
              .filter((m) => m.provider === p
                && (!s.settings.disabledModels.includes(`${p}:${m.id}`)
                  || (s.settings.provider === p && s.settings.model === m.id)))
              .map((m) => ({ id: m.id, label: `${m.label} (custom)`, free: false })),
          ];
          if (models.length === 0) return null;
          return (
            <div key={p}>
              <div className="mb-1.5 flex items-center gap-2 px-1">
                <ProviderLogo provider={p} size={22} />
                <span className="text-xs font-semibold uppercase tracking-wide text-sub dark:text-slate-400">
                  {PROVIDERS[p].label}
                </span>
                {connected
                  ? <span className="ml-auto shrink-0 whitespace-nowrap rounded-full bg-emerald2/10 px-2 py-0.5 text-[11px] font-semibold text-emerald2">● Ready</span>
                  : <span className="ml-auto shrink-0 whitespace-nowrap rounded-full bg-canvas px-2 py-0.5 text-[11px] font-medium text-sub dark:bg-surface dark:text-slate-400">Add key</span>}
              </div>
              <div className="space-y-0.5">
                {models.map((m) => {
                  const active = s.settings.provider === p && s.settings.model === m.id;
                  return (
                    <button key={m.id} onClick={() => clickModel(p, m.id, m.label)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-canvas dark:hover:bg-surface ${active ? 'bg-cobalt/10' : ''}`}>
                      <ModelLogo provider={p} modelId={m.id} size={28} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{m.label}</span>
                        <span className="block truncate font-mono text-[11px] text-sub dark:text-slate-500">{m.id}</span>
                      </span>
                      {m.free && (
                        <span className="shrink-0 rounded-full bg-emerald2/10 px-2 py-0.5 text-[11px] font-semibold text-emerald2">FREE</span>
                      )}
                      {active && <Check size={16} strokeWidth={2} className="shrink-0 text-cobalt" />}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {pending && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog" aria-modal="true" aria-label={`Connect ${PROVIDERS[pending.provider].label}`}
          onClick={() => { if (!saving) setPending(null); }}>
          <form
            className="w-full max-w-sm rounded-2xl border border-line bg-white p-5 shadow-soft dark:border-white/10 dark:bg-elevated"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => { e.preventDefault(); void connect(); }}
          >
            <div className="flex items-start gap-3">
              <ProviderLogo provider={pending.provider} size={36} />
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold tracking-tight">Connect {PROVIDERS[pending.provider].label}</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-sub dark:text-slate-400">
                  Paste your {PROVIDERS[pending.provider].label} API key to start chatting with {pending.label}.
                  Stored locally in your browser only.
                </p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setPending(null)}
                className="shrink-0 rounded-lg p-1 text-sub hover:bg-canvas dark:hover:bg-surface">
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>
            <input
              ref={keyRef}
              type="password"
              autoComplete="new-password"
              name="vaultmind-connect-api-key"
              aria-label={`${PROVIDERS[pending.provider].label} API key`}
              className={`${inputCls} mt-4 font-mono`}
              placeholder={KEY_PLACEHOLDERS[pending.provider] ?? `Paste ${PROVIDERS[pending.provider].label} API key`}
              value={key}
              onChange={(e) => { setKey(e.target.value); setError(''); }}
            />
            {(error || warning) && (
              <p role="alert" className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                {error || warning}
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="submit" className={`${btnPrimary} shrink-0 whitespace-nowrap`} disabled={!key.trim() || saving}>
                {saving
                  ? <><Loader2 size={15} strokeWidth={2} className="animate-spin" /> Connecting &amp; loading live models...</>
                  : <><KeyRound size={15} strokeWidth={1.75} /> Connect &amp; Start Chatting</>}
              </button>
              {KEY_LINKS[pending.provider] && (
                <a className={`${btnGhost} shrink-0 whitespace-nowrap`} href={KEY_LINKS[pending.provider]!.url}
                  target="_blank" rel="noopener noreferrer">
                  {KEY_LINKS[pending.provider]!.label}
                </a>
              )}
            </div>
          </form>
        </div>,
        document.body,
      )}
    </>
  );
}
