import { useState } from 'react';
import { Puzzle, ShieldCheck, FileText, LayoutDashboard, GitBranch, Wand2, Workflow, FileDown, Table2 } from 'lucide-react';
import { useStore } from '../store/store';
import { btnGhost, inputCls, labelCls } from '../components/ui';
import { readGitHubRepo, optimizePrompt } from '../core/plugins/plugins';
import type { PluginState } from '../types';

const PLUGINS: { key: keyof PluginState; name: string; desc: string; icon: typeof ShieldCheck }[] = [
  { key: 'piiShield', name: 'Auto PII Privacy Shield', icon: ShieldCheck,
    desc: 'Masks emails, IBANs, cards, phone numbers and your client names locally before sending, restores them in the reply.' },
  { key: 'docReader', name: 'Local Document Reader', icon: FileText,
    desc: 'Attach .pdf, .csv, .md, .txt or .json in chat — parsed 100% in your browser, never uploaded.' },
  { key: 'artifacts', name: 'Live Artifacts Canvas', icon: LayoutDashboard,
    desc: 'HTML/SVG from the model renders in a hardened sandbox that cannot reach your keys or storage.' },
  { key: 'githubReader', name: 'GitHub Public Repo Reader', icon: GitBranch,
    desc: 'Pull a public repo README and file list into context for code questions.' },
  { key: 'promptOptimizer', name: 'Prompt Optimizer', icon: Wand2,
    desc: 'One click turns a rough prompt into structured instructions, locally.' },
  { key: 'mermaid', name: 'Mermaid Diagram Renderer', icon: Workflow,
    desc: 'Mermaid code blocks in chat render as clean SVG flowcharts with 1-click SVG download, sanitized locally.' },
  { key: 'chatExport', name: '1-Click Chat Export', icon: FileDown,
    desc: 'Download the current conversation as clean Markdown or print-ready PDF from the chat header.' },
  { key: 'structuredOutput', name: 'Structured Output / JSON & CSV Extractor', icon: Table2,
    desc: 'Turn AI tables and lists into instant downloadable .csv or .json files, parsed on your device.' },
];

export default function PluginsView() {
  const s = useStore();
  const [repoUrl, setRepoUrl] = useState('');
  const [repoBusy, setRepoBusy] = useState(false);
  const [rawPrompt, setRawPrompt] = useState('');

  async function loadRepo() {
    setRepoBusy(true);
    try {
      const ctx = await readGitHubRepo(repoUrl);
      const id = s.newChat();
      s.updateChat(id, {
        title: `Repo: ${ctx.repo}`,
        messages: [{
          id: 'ctx-' + id, role: 'system', createdAt: Date.now(),
          content: `GitHub repo ${ctx.repo}\n\nFiles:\n${ctx.files.join('\n')}\n\nREADME:\n${ctx.readme}`,
        }],
      });
      s.toast(`Loaded ${ctx.repo} into a new chat. Ask about it in Chat.`);
    } catch (e) {
      s.toast(e instanceof Error ? e.message : 'Could not read that repo.');
    } finally {
      setRepoBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6">
      <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
        <Puzzle size={20} strokeWidth={1.75} className="text-cobalt" /> Browser Plugins
      </h1>
      <p className="mt-1 text-sm text-sub dark:text-slate-400">
        Eight built-in plugins, $0, running entirely in your browser. Toggle per workspace.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {PLUGINS.map(({ key, name, desc, icon: Icon }) => {
          const on = s.plugins[key];
          return (
            <div key={key} className="rounded-2xl border border-line bg-white p-4 shadow-soft dark:border-white/10 dark:bg-elevated">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-medium tracking-tight">
                  <Icon size={17} strokeWidth={1.75} className="text-emerald2" /> {name}
                </h2>
                <button
                  role="switch" aria-checked={on} aria-label={name}
                  onClick={() => s.setPlugin(key, !on)}
                  className={`h-6 w-11 rounded-full p-0.5 transition-colors ${on ? 'bg-emerald2' : 'bg-line dark:bg-white/15'}`}
                >
                  <span className={`block h-5 w-5 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
                </button>
              </div>
              <p className="mt-1.5 text-sm text-sub dark:text-slate-400">{desc}</p>
            </div>
          );
        })}
      </div>

      {s.plugins.githubReader && (
        <div className="mt-6 rounded-2xl border border-line bg-white p-4 shadow-soft dark:border-white/10 dark:bg-elevated">
          <label className={labelCls}>GitHub Public Repo Reader</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input className={inputCls} value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="https://github.com/owner/repo" />
            <button className={btnGhost} disabled={repoBusy || !repoUrl.trim()} onClick={() => void loadRepo()}>
              {repoBusy ? 'Loading…' : 'Load into new chat'}
            </button>
          </div>
        </div>
      )}

      {s.plugins.promptOptimizer && (
        <div className="mt-4 rounded-2xl border border-line bg-white p-4 shadow-soft dark:border-white/10 dark:bg-elevated">
          <label className={labelCls}>Prompt Optimizer (local)</label>
          <textarea className={inputCls} rows={3} value={rawPrompt} onChange={(e) => setRawPrompt(e.target.value)}
            placeholder="Write a rough prompt…" />
          <button className={`${btnGhost} mt-2`} disabled={!rawPrompt.trim()}
            onClick={() => setRawPrompt((v) => optimizePrompt(v))}>
            <Wand2 size={15} strokeWidth={1.75} /> Optimize
          </button>
        </div>
      )}

      <div className="mt-4 rounded-2xl border border-line bg-white p-4 shadow-soft dark:border-white/10 dark:bg-elevated">
        <label className={labelCls}>PII Shield — custom terms to always mask (comma separated)</label>
        <input className={inputCls} value={s.settings.customPiiTerms}
          onChange={(e) => s.setSettings({ customPiiTerms: e.target.value })}
          placeholder="e.g. Acme GmbH, Anna Schmidt, Project Falcon" />
        <p className="mt-2 text-xs text-sub dark:text-slate-500">
          These become [CLIENT_1], [CLIENT_2]… before sending and are restored in the reply. Stored only on this device.
        </p>
      </div>
    </div>
  );
}
