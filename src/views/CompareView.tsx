import { useState } from 'react';
import { Scale, Send } from 'lucide-react';
import { useStore, allSkills } from '../store/store';
import { SafeMarkdown, btnPrimary, inputCls, labelCls } from '../components/ui';
import { ModelLogo } from '../components/logos';
import { PROVIDERS, streamChat, streamDemo, estimateTokens, estimateCostEur, formatCost } from '../core/providers/providers';
import { maskPii, restorePii } from '../core/pii/pii';
import type { ProviderId } from '../types';

interface Slot { provider: ProviderId; model: string; output: string; tokens: number; cost: number; error: string }

const initial: Slot[] = [
  { provider: 'openrouter', model: 'openrouter/free', output: '', tokens: 0, cost: 0, error: '' },
  { provider: 'openrouter', model: 'meta-llama/llama-3.3-70b-instruct:free', output: '', tokens: 0, cost: 0, error: '' },
  { provider: 'gemini', model: 'gemini-3.5-flash-lite', output: '', tokens: 0, cost: 0, error: '' },
];

export default function CompareView() {
  const s = useStore();
  const [prompt, setPrompt] = useState('');
  const [slots, setSlots] = useState<Slot[]>(initial);
  const [count, setCount] = useState(2);
  const [busy, setBusy] = useState(false);

  async function run() {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    const skill = allSkills(s).find((x) => x.id === s.activeSkillId);
    let mapping = new Map<string, string>();
    let promptForModel = prompt;
    if (s.plugins.piiShield) {
      const terms = s.settings.customPiiTerms.split(',').map((t) => t.trim()).filter(Boolean);
      const r = maskPii(prompt, terms);
      promptForModel = r.masked;
      mapping = r.mapping;
    }
    setSlots((prev) => prev.map((x) => ({ ...x, output: '', error: '', tokens: 0, cost: 0 })));

    await Promise.all(
      slots.slice(0, count).map(async (slot, i) => {
        let acc = '';
        const onToken = (t: string) => {
          acc += t;
          setSlots((prev) => prev.map((x, j) => (j === i ? { ...x, output: restorePii(acc, mapping) } : x)));
        };
        try {
          const key = s.apiKeys[slot.provider] ?? '';
          if (s.settings.demoMode || (!key && slot.provider !== 'custom')) {
            await streamDemo(promptForModel, skill?.instructions ?? '', onToken);
          } else {
            await streamChat({
              provider: slot.provider, model: slot.model, apiKey: key,
              customBaseUrl: s.settings.customBaseUrl, system: skill?.instructions ?? '',
              messages: [{ role: 'user', content: promptForModel }], onToken,
            });
          }
          const tokens = estimateTokens(promptForModel + acc);
          setSlots((prev) => prev.map((x, j) =>
            j === i ? { ...x, tokens, cost: estimateCostEur(slot.provider, slot.model, tokens) } : x));
        } catch (e) {
          setSlots((prev) => prev.map((x, j) =>
            j === i ? { ...x, error: e instanceof Error ? e.message : 'Failed' } : x));
        }
      }),
    );
    setBusy(false);
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6">
      <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
        <Scale size={20} strokeWidth={1.75} className="text-cobalt" /> Side-by-Side Compare
      </h1>
      <p className="mt-1 text-sm text-sub dark:text-slate-400">
        One prompt, 2–3 models at once. PII Shield applies before anything is sent.
      </p>

      <div className="mt-5 rounded-2xl border border-line bg-white p-4 shadow-soft dark:border-white/10 dark:bg-elevated">
        <label className={labelCls}>Prompt</label>
        <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3}
          placeholder="Ask the same thing to every model…"
          className="w-full resize-none rounded-xl border border-line bg-transparent px-3 py-2.5 text-[15px] outline-none focus:border-cobalt dark:border-white/10" />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {[2, 3].map((n) => (
            <button key={n} onClick={() => setCount(n)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${count === n ? 'bg-cobalt text-white' : 'border border-line dark:border-white/10'}`}>
              {n} models
            </button>
          ))}
          <button className={`${btnPrimary} ml-auto`} disabled={busy || !prompt.trim()} onClick={() => void run()}>
            <Send size={15} strokeWidth={1.75} /> {busy ? 'Running…' : 'Compare'}
          </button>
        </div>
      </div>

      <div className={`mt-4 grid gap-4 ${count === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
        {slots.slice(0, count).map((slot, i) => (
          <div key={i} className="flex min-h-[280px] flex-col rounded-2xl border border-line bg-white p-4 shadow-soft dark:border-white/10 dark:bg-elevated">
            <div className="flex items-start gap-3">
              <ModelLogo provider={slot.provider} modelId={slot.model} size={32} />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 min-h-[2.5rem] break-words text-sm font-semibold leading-snug">
                  {PROVIDERS[slot.provider].models.find((m) => m.id === slot.model)?.label ?? slot.model}
                </p>
                <p title={`${PROVIDERS[slot.provider].label} · ${slot.model}`}
                  className="mt-0.5 truncate font-mono text-[11px] leading-5 text-sub dark:text-slate-500">
                  {PROVIDERS[slot.provider].label} · {slot.model}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-2">
              <select aria-label="Provider" className={inputCls} value={slot.provider}
                onChange={(e) => {
                  const provider = e.target.value as ProviderId;
                  setSlots((prev) => prev.map((x, j) => j === i
                    ? { ...x, provider, model: PROVIDERS[provider].models[0].id } : x));
                }}>
                {(Object.keys(PROVIDERS) as ProviderId[]).map((p) => (
                  <option key={p} value={p}>{PROVIDERS[p].label}</option>
                ))}
              </select>
              <select aria-label="Model" className={inputCls} value={slot.model}
                onChange={(e) => setSlots((prev) => prev.map((x, j) => j === i ? { ...x, model: e.target.value } : x))}>
                {PROVIDERS[slot.provider].models.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </div>
            <div className="mt-3 flex-1 overflow-y-auto">
              {slot.error
                ? <p className="text-sm text-red-600">{slot.error}</p>
                : slot.output
                  ? <SafeMarkdown text={slot.output} />
                  : <p className="text-sm text-sub dark:text-slate-500">Output will stream here.</p>}
            </div>
            {slot.tokens > 0 && (
              <p className="mt-2 font-mono text-[11px] tabular-nums text-sub dark:text-slate-500">
                ~{slot.tokens.toLocaleString()} tokens · {formatCost(slot.cost, s.settings.currency)}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
