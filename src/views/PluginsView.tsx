import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Blocks, Check, ChevronDown, ChevronRight, Download, FileDown, FileText, GitBranch,
  LayoutDashboard, Plug, Plus, Puzzle, Search, Server, Settings2, ShieldAlert, ShieldCheck,
  Table2, Trash2, Wand2, Workflow, X, type LucideIcon,
} from 'lucide-react';
import { useStore, allSkills } from '../store/store';
import { Modal, Toggle, StatusDot, btnPrimary, btnGhost, inputCls, labelCls } from '../components/ui';
import { PLUGIN_CATALOG, readGitHubRepo, optimizePrompt } from '../core/plugins/plugins';
import { CURATED_MCPS, validateMcpUrl, probeMcpEndpoint, type McpProbeResult } from '../core/plugins/mcp';
import { SKILL_CATEGORIES, fetchGitHubSkill, type ImportedSkillDraft } from '../core/skills/skills';
import { uid, type PluginKey } from '../types';

type Tab = 'plugins' | 'mcps' | 'skills';
type Selection =
  | { kind: 'plugin'; key: PluginKey }
  | { kind: 'mcp'; id: string }
  | { kind: 'skill'; id: string }
  | null;

const PLUGIN_ICONS: Record<PluginKey, LucideIcon> = {
  piiShield: ShieldCheck,
  docReader: FileText,
  artifacts: LayoutDashboard,
  githubReader: GitBranch,
  promptOptimizer: Wand2,
  mermaid: Workflow,
  chatExport: FileDown,
  structuredOutput: Table2,
};

const PLUGIN_NOTES: Partial<Record<PluginKey, string>> = {
  docReader: 'Attach .pdf, .csv, .md, .txt or .json files in chat. They are parsed 100% in your browser and never uploaded anywhere.',
  artifacts: 'HTML/SVG from the model renders in a hardened sandbox (allow-scripts only, never allow-same-origin), so it cannot reach your keys or storage.',
  mermaid: 'Mermaid code blocks in chat render as clean SVG flowcharts with 1-click SVG download. Rendering and sanitizing happen locally.',
  chatExport: 'Use the export button in the chat header to download the current conversation as clean Markdown or print-ready PDF.',
  structuredOutput: 'When a reply contains a table, JSON or list, download buttons appear under it to save .csv or .json — parsed on your device.',
};

const cardCls =
  'flex flex-col rounded-2xl border border-line bg-white p-4 shadow-soft dark:border-white/10 dark:bg-elevated';
const btnSmall =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium hover:bg-canvas dark:border-white/10 dark:bg-surface dark:hover:bg-elevated';
const btnInstall =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-transparent px-3 py-1.5 text-xs font-medium text-sub transition-colors hover:border-cobalt hover:text-cobalt dark:border-white/20 dark:text-slate-300 dark:hover:border-cobalt dark:hover:text-cobalt';
const installedPill =
  'inline-flex items-center gap-1 rounded-full border border-emerald2/30 bg-emerald2/10 px-2.5 py-1 text-xs font-medium text-emerald2';

function McpWarning() {
  return (
    <div className="flex gap-2 rounded-2xl border border-amber-300/60 bg-amber-50 p-3.5 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
      <ShieldAlert size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" />
      <p>
        <strong>Only connect MCP endpoints you fully trust.</strong> An MCP server exposes tools that can
        read — and potentially change or delete — data on the systems behind it. VaultMind connects
        directly from your browser (no proxy) and only allows <span className="font-mono text-xs">https://</span> URLs,
        plus <span className="font-mono text-xs">http://localhost</span> for bridges on your own machine.
      </p>
    </div>
  );
}

export default function PluginsView({ initialTab = 'plugins' }: { initialTab?: Tab }) {
  const s = useStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('All');
  const [installedQuery, setInstalledQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<Tab, boolean>>({ plugins: true, mcps: true, skills: true });
  const [selection, setSelection] = useState<Selection>(null);
  const [inspectorTab, setInspectorTab] = useState<'overview' | 'settings'>('overview');

  const [createPluginOpen, setCreatePluginOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [mcpForm, setMcpForm] = useState({ name: '', url: '', description: '' });
  const [mcpFormError, setMcpFormError] = useState('');
  const [skillModalOpen, setSkillModalOpen] = useState(false);
  const [skillForm, setSkillForm] = useState({ name: '', category: 'Custom', description: '', instructions: '' });
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [draft, setDraft] = useState<ImportedSkillDraft | null>(null);

  // Inspector-local state
  const [repoUrl, setRepoUrl] = useState('');
  const [repoBusy, setRepoBusy] = useState(false);
  const [rawPrompt, setRawPrompt] = useState('');
  const [optimized, setOptimized] = useState('');
  const [mcpDraft, setMcpDraft] = useState({ name: '', url: '', description: '' });
  const [probe, setProbe] = useState<{ busy: boolean; result: McpProbeResult | null }>({ busy: false, result: null });

  const skills = allSkills(s);
  const installedPlugins = PLUGIN_CATALOG.filter((p) => s.settings.installedPlugins.includes(p.key));
  const installedSkills = skills.filter((x) => s.enabledSkillIds.includes(x.id));
  const mcpServers = s.settings.mcpServers;

  const selectedPlugin = selection?.kind === 'plugin' ? PLUGIN_CATALOG.find((p) => p.key === selection.key) : undefined;
  const selectedMcp = selection?.kind === 'mcp' ? mcpServers.find((m) => m.id === selection.id) : undefined;
  const selectedSkill = selection?.kind === 'skill' ? skills.find((x) => x.id === selection.id) : undefined;

  useEffect(() => {
    if (selectedMcp) {
      setMcpDraft({ name: selectedMcp.name, url: selectedMcp.url, description: selectedMcp.description });
      setProbe({ busy: false, result: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection?.kind === 'mcp' ? selection.id : null]);

  function switchTab(next: Tab) {
    setTab(next);
    setCat('All');
    setQuery('');
  }

  function openInspector(sel: Exclude<Selection, null>) {
    setSelection(sel);
    setInspectorTab('overview');
  }

  // ---- Catalog data ----
  const q = query.trim().toLowerCase();
  const matches = (name: string, desc: string, category: string) =>
    (cat === 'All' || category === cat) &&
    (!q || name.toLowerCase().includes(q) || desc.toLowerCase().includes(q) || category.toLowerCase().includes(q));

  const pluginCards = PLUGIN_CATALOG.filter((p) => matches(p.name, p.desc, p.category));
  const mcpCards = useMemo(() => {
    const curatedUrls = new Set(CURATED_MCPS.map((m) => m.url).filter(Boolean));
    const extra = mcpServers
      .filter((m) => !curatedUrls.has(m.url))
      .map((m) => ({ id: 'srv-' + m.id, name: m.name, url: m.url, description: m.description, category: 'Connected' }));
    return [...CURATED_MCPS, ...extra];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.settings.mcpServers]);
  const mcpCardList = mcpCards.filter((m) => matches(m.name, m.description, m.category));
  const skillCards = skills.filter((x) => matches(x.name, x.description, x.category));

  const categories: string[] =
    tab === 'plugins'
      ? [...new Set(PLUGIN_CATALOG.map((p) => p.category))]
      : tab === 'mcps'
        ? [...new Set(mcpCards.map((m) => m.category))]
        : [...SKILL_CATEGORIES, ...new Set(skills.map((x) => x.category).filter((c) => !SKILL_CATEGORIES.includes(c)))];

  const iq = installedQuery.trim().toLowerCase();
  const iqMatch = (name: string) => !iq || name.toLowerCase().includes(iq);

  // ---- Actions ----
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

  function connectMcp() {
    try {
      const url = validateMcpUrl(mcpForm.url);
      if (!mcpForm.name.trim()) throw new Error('Give the MCP server a name.');
      s.addMcpServer({ name: mcpForm.name.trim(), url, description: mcpForm.description.trim(), enabled: true, curated: false });
      setConnectOpen(false);
      setMcpForm({ name: '', url: '', description: '' });
      setMcpFormError('');
      s.toast('MCP server connected. It appears under Installed on the left.');
    } catch (e) {
      setMcpFormError(e instanceof Error ? e.message : 'Could not connect that MCP server.');
    }
  }

  async function doImport() {
    setImporting(true);
    try {
      setDraft(await fetchGitHubSkill(importUrl));
      setSkillModalOpen(false);
    } catch (e) {
      s.toast(e instanceof Error ? e.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  }

  async function testMcp() {
    setProbe({ busy: true, result: null });
    try {
      setProbe({ busy: false, result: await probeMcpEndpoint(mcpDraft.url) });
    } catch (e) {
      setProbe({ busy: false, result: { ok: false, detail: e instanceof Error ? e.message : 'Invalid URL.' } });
    }
  }

  function saveMcpDraft() {
    if (!selectedMcp) return;
    try {
      const url = validateMcpUrl(mcpDraft.url);
      s.updateMcpServer(selectedMcp.id, { name: mcpDraft.name.trim() || selectedMcp.name, url, description: mcpDraft.description.trim() });
      s.toast('MCP server updated.');
    } catch (e) {
      s.toast(e instanceof Error ? e.message : 'Could not save.');
    }
  }

  function useSkillInChat(id: string) {
    if (!s.enabledSkillIds.includes(id)) s.toggleSkill(id);
    s.setActiveSkill(id);
    navigate('/');
  }

  function uninstallSelection() {
    if (!selection) return;
    if (selection.kind === 'plugin' && selectedPlugin) {
      s.uninstallPlugin(selection.key);
      s.toast(`${selectedPlugin.name} uninstalled.`);
    } else if (selection.kind === 'mcp' && selectedMcp) {
      s.removeMcpServer(selection.id);
      s.toast(`${selectedMcp.name} removed.`);
    } else if (selection.kind === 'skill' && selectedSkill) {
      if (!selectedSkill.builtIn) {
        s.deleteCustomSkill(selection.id);
        s.toast('Skill deleted.');
      } else {
        if (s.enabledSkillIds.includes(selection.id)) s.toggleSkill(selection.id);
        if (s.activeSkillId === selection.id) s.setActiveSkill(null);
        s.toast(`${selectedSkill.name} disabled.`);
      }
    }
    setSelection(null);
  }

  const tabMeta: Record<Tab, { title: string; sub: string; primary: string; onPrimary: () => void }> = {
    plugins: {
      title: 'Plugins',
      sub: 'Built-in browser plugins, $0, running entirely on your device. Install, then configure.',
      primary: 'Create Plugin',
      onPrimary: () => setCreatePluginOpen(true),
    },
    mcps: {
      title: 'MCP Servers',
      sub: 'Model Context Protocol endpoints your chats can call as tools. Stored locally, connected browser-direct.',
      primary: 'Connect MCP URL',
      onPrimary: () => { setMcpForm({ name: '', url: '', description: '' }); setMcpFormError(''); setConnectOpen(true); },
    },
    skills: {
      title: 'Skills',
      sub: `${skills.length} skills. One click turns a general model into a niche specialist. Skills are plain instructions, stored locally.`,
      primary: 'Create or Import GitHub SKILL.md',
      onPrimary: () => setSkillModalOpen(true),
    },
  };

  const storeTabs: { key: Tab; label: string; icon: LucideIcon; count: number }[] = [
    { key: 'plugins', label: 'Plugins', icon: Puzzle, count: PLUGIN_CATALOG.length },
    { key: 'mcps', label: 'MCPs', icon: Server, count: mcpCards.length },
    { key: 'skills', label: 'Skills', icon: Blocks, count: skills.length },
  ];

  function installedGroup(
    key: Tab,
    label: string,
    total: number,
    items: { id: string; name: string; on: boolean; selected: boolean; onClick: () => void }[],
  ) {
    const open = openGroups[key];
    return (
      <div key={key} className="mt-1">
        <button
          className="flex w-full items-center gap-1 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-sub hover:bg-canvas dark:text-slate-400 dark:hover:bg-surface"
          onClick={() => setOpenGroups((g) => ({ ...g, [key]: !g[key] }))}
          aria-expanded={open}
        >
          {open ? <ChevronDown size={13} strokeWidth={1.75} /> : <ChevronRight size={13} strokeWidth={1.75} />}
          {label} ({total})
        </button>
        {open && (
          <div className="ml-1">
            {items.length === 0 && <p className="px-2 py-1 text-xs text-sub dark:text-slate-500">Nothing here yet.</p>}
            {items.map((item) => (
              <button
                key={item.id}
                onClick={item.onClick}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${
                  item.selected
                    ? 'bg-cobalt/10 font-medium text-cobalt dark:bg-cobalt/20'
                    : 'hover:bg-canvas dark:hover:bg-surface'
                }`}
              >
                <StatusDot on={item.on} />
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---- Inspector ----
  function renderInspector() {
    if (!selection) return null;
    let icon: LucideIcon = Puzzle;
    let name = '';
    let category = '';
    let on = false;
    let onToggle: (v: boolean) => void = () => {};
    let uninstallLabel = 'Uninstall';

    if (selection.kind === 'plugin' && selectedPlugin) {
      icon = PLUGIN_ICONS[selectedPlugin.key];
      name = selectedPlugin.name;
      category = selectedPlugin.category;
      on = s.plugins[selectedPlugin.key];
      onToggle = (v) => s.setPlugin(selectedPlugin.key, v);
    } else if (selection.kind === 'mcp' && selectedMcp) {
      icon = Server;
      name = selectedMcp.name;
      category = selectedMcp.curated ? 'Curated MCP' : 'Custom MCP';
      on = selectedMcp.enabled;
      onToggle = (v) => s.updateMcpServer(selectedMcp.id, { enabled: v });
      uninstallLabel = 'Remove server';
    } else if (selection.kind === 'skill' && selectedSkill) {
      icon = Blocks;
      name = selectedSkill.name;
      category = selectedSkill.category;
      on = s.enabledSkillIds.includes(selectedSkill.id);
      onToggle = () => s.toggleSkill(selectedSkill.id);
      uninstallLabel = selectedSkill.builtIn ? 'Uninstall (disable)' : 'Delete skill';
    } else {
      return null;
    }
    const Icon = icon;

    return (
      <section className="mb-5 rounded-2xl border border-cobalt/30 bg-white p-4 shadow-soft dark:border-cobalt/40 dark:bg-elevated">
        <div className="flex flex-wrap items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cobalt/10 text-cobalt">
            <Icon size={19} strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-semibold tracking-tight">{name}</h2>
            <p className="text-xs text-sub dark:text-slate-400">
              {category} · {on ? 'Enabled' : 'Disabled'}
              {selection.kind === 'skill' && s.activeSkillId === selection.id ? ' · Active in Chat' : ''}
            </p>
          </div>
          <Toggle on={on} onChange={onToggle} label={name} />
          <button aria-label="Close inspector" onClick={() => setSelection(null)}
            className="rounded-lg p-1.5 text-sub hover:bg-canvas dark:hover:bg-surface">
            <X size={17} strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-b border-line pb-3 dark:border-white/10">
          {(['overview', 'settings'] as const).map((t) => (
            <button key={t} onClick={() => setInspectorTab(t)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium capitalize ${
                inspectorTab === t
                  ? 'bg-cobalt text-white'
                  : 'border border-line bg-white text-sub hover:bg-canvas dark:border-white/10 dark:bg-surface dark:text-slate-400'
              }`}>
              {t}
            </button>
          ))}
          <button onClick={uninstallSelection}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:hover:bg-red-500/10">
            <Trash2 size={13} strokeWidth={1.75} /> {uninstallLabel}
          </button>
        </div>

        <div className="pt-4">
          {inspectorTab === 'overview' && selection.kind === 'plugin' && selectedPlugin && (
            <div className="space-y-2 text-sm">
              <p className="text-sub dark:text-slate-400">{selectedPlugin.desc}</p>
              <p className="text-xs text-sub dark:text-slate-500">
                {selectedPlugin.preinstalled ? 'Preinstalled with VaultMind. ' : 'Installed from the catalog. '}
                Runs 100% in your browser — no data leaves this device because of this plugin.
              </p>
            </div>
          )}
          {inspectorTab === 'overview' && selection.kind === 'mcp' && selectedMcp && (
            <div className="space-y-3 text-sm">
              <p className="text-sub dark:text-slate-400">{selectedMcp.description || 'No description.'}</p>
              <p className="break-all rounded-xl bg-canvas px-3 py-2 font-mono text-xs dark:bg-surface">{selectedMcp.url}</p>
              <McpWarning />
            </div>
          )}
          {inspectorTab === 'overview' && selection.kind === 'skill' && selectedSkill && (
            <div className="space-y-3 text-sm">
              <p className="text-sub dark:text-slate-400">{selectedSkill.description}</p>
              <p className="text-xs text-sub dark:text-slate-500">
                {selectedSkill.builtIn ? 'Built-in skill. ' : 'Your custom skill. '}
                Plain instructions only — nothing runs as code. Stored on this device.
              </p>
              <button className={btnPrimary} onClick={() => useSkillInChat(selectedSkill.id)}>
                {s.activeSkillId === selectedSkill.id ? 'Active in Chat — open Chat' : 'Use in Chat'}
              </button>
            </div>
          )}

          {inspectorTab === 'settings' && selection.kind === 'plugin' && selectedPlugin && (
            <div>
              {selectedPlugin.key === 'piiShield' && (
                <div>
                  <label className={labelCls}>Custom terms to always mask (comma separated)</label>
                  <input className={inputCls} value={s.settings.customPiiTerms}
                    onChange={(e) => s.setSettings({ customPiiTerms: e.target.value })}
                    placeholder="e.g. Acme GmbH, Anna Schmidt, Project Falcon" />
                  <p className="mt-2 text-xs text-sub dark:text-slate-500">
                    These become [CLIENT_1], [CLIENT_2]… before sending and are restored in the reply. Stored only on this device.
                  </p>
                </div>
              )}
              {selectedPlugin.key === 'githubReader' && (
                <div>
                  <label className={labelCls}>Load a public repo into a new chat</label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input className={inputCls} value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)}
                      placeholder="https://github.com/owner/repo" />
                    <button className={`${btnGhost} shrink-0`} disabled={repoBusy || !repoUrl.trim()} onClick={() => void loadRepo()}>
                      {repoBusy ? 'Loading…' : 'Load into new chat'}
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-sub dark:text-slate-500">
                    Pulls the README and file list from the public GitHub API into chat context. Public repos only.
                  </p>
                </div>
              )}
              {selectedPlugin.key === 'promptOptimizer' && (
                <div className="space-y-4">
                  <div>
                    <label className={labelCls}>Optimizer prefix (prepended to every optimized prompt)</label>
                    <textarea className={inputCls} rows={2} value={s.settings.optimizerPrompt}
                      onChange={(e) => s.setSettings({ optimizerPrompt: e.target.value })}
                      placeholder="e.g. Always answer in simple English for a European freelancer audience." />
                  </div>
                  <div>
                    <label className={labelCls}>Test the optimizer (local)</label>
                    <textarea className={inputCls} rows={3} value={rawPrompt} onChange={(e) => setRawPrompt(e.target.value)}
                      placeholder="Write a rough prompt…" />
                    <button className={`${btnGhost} mt-2`} disabled={!rawPrompt.trim()}
                      onClick={() => setOptimized(
                        (s.settings.optimizerPrompt.trim() ? s.settings.optimizerPrompt.trim() + '\n\n' : '') + optimizePrompt(rawPrompt),
                      )}>
                      <Wand2 size={15} strokeWidth={1.75} /> Optimize
                    </button>
                    {optimized && (
                      <pre className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-canvas p-4 font-mono text-xs leading-relaxed dark:bg-surface">
                        {optimized}
                      </pre>
                    )}
                  </div>
                </div>
              )}
              {PLUGIN_NOTES[selectedPlugin.key] && (
                <p className="text-sm text-sub dark:text-slate-400">{PLUGIN_NOTES[selectedPlugin.key]}</p>
              )}
              {!PLUGIN_NOTES[selectedPlugin.key] &&
                !['piiShield', 'githubReader', 'promptOptimizer'].includes(selectedPlugin.key) && (
                  <p className="text-sm text-sub dark:text-slate-400">No extra settings — use the toggle above to enable or disable.</p>
                )}
            </div>
          )}

          {inspectorTab === 'settings' && selection.kind === 'mcp' && selectedMcp && (
            <div className="space-y-3">
              <div>
                <label className={labelCls}>Name</label>
                <input className={inputCls} value={mcpDraft.name}
                  onChange={(e) => setMcpDraft({ ...mcpDraft, name: e.target.value })} />
              </div>
              <div>
                <label className={labelCls}>Endpoint URL (https, or http on localhost)</label>
                <input className={inputCls} value={mcpDraft.url}
                  onChange={(e) => setMcpDraft({ ...mcpDraft, url: e.target.value })}
                  placeholder="https://example.com/mcp" />
              </div>
              <div>
                <label className={labelCls}>Description</label>
                <input className={inputCls} value={mcpDraft.description}
                  onChange={(e) => setMcpDraft({ ...mcpDraft, description: e.target.value })} />
              </div>
              <div className="flex flex-wrap gap-2">
                <button className={btnPrimary} onClick={saveMcpDraft}>Save</button>
                <button className={btnGhost} disabled={probe.busy || !mcpDraft.url.trim()} onClick={() => void testMcp()}>
                  <Plug size={15} strokeWidth={1.75} /> {probe.busy ? 'Testing…' : 'Test connection'}
                </button>
              </div>
              {probe.result && (
                <p className={`rounded-xl px-3 py-2 text-sm ${
                  probe.result.ok
                    ? 'bg-emerald2/10 text-emerald2'
                    : 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'
                }`}>
                  {probe.result.detail}
                </p>
              )}
              <McpWarning />
            </div>
          )}

          {inspectorTab === 'settings' && selection.kind === 'skill' && selectedSkill && (
            <div className="space-y-3">
              <p className="text-sm text-sub dark:text-slate-400">
                Category: <span className="font-medium text-inherit">{selectedSkill.category}</span>
                {selectedSkill.builtIn ? ' · Built-in' : ' · Custom'}
              </p>
              <div>
                <label className={labelCls}>Instructions (plain text, exactly as sent)</label>
                <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-xl bg-canvas p-4 font-mono text-xs leading-relaxed dark:bg-surface">
                  {selectedSkill.instructions}
                </pre>
              </div>
              <button className={btnGhost} onClick={() => useSkillInChat(selectedSkill.id)}>
                {s.activeSkillId === selectedSkill.id ? 'Active in Chat — open Chat' : 'Use in Chat'}
              </button>
            </div>
          )}
        </div>
      </section>
    );
  }

  // ---- Catalog cards ----
  function renderCards() {
    if (tab === 'plugins') {
      if (pluginCards.length === 0) return <p className="mt-6 text-sm text-sub dark:text-slate-400">No plugins match your search.</p>;
      return (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {pluginCards.map((p) => {
            const Icon = PLUGIN_ICONS[p.key];
            const installed = s.settings.installedPlugins.includes(p.key);
            return (
              <div key={p.key} className={cardCls}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="flex items-center gap-2 font-medium tracking-tight">
                    <Icon size={17} strokeWidth={1.75} className="shrink-0 text-emerald2" /> {p.name}
                  </h3>
                  <span className="shrink-0 rounded-full bg-canvas px-2 py-0.5 text-[11px] font-medium text-sub dark:bg-surface dark:text-slate-400">
                    {p.category}
                  </span>
                </div>
                <p className="mt-1.5 flex-1 text-sm text-sub dark:text-slate-400">{p.desc}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {installed ? (
                    <>
                      <span className={installedPill}><Check size={13} strokeWidth={1.75} /> Installed</span>
                      <button className={btnSmall} onClick={() => openInspector({ kind: 'plugin', key: p.key })}>
                        <Settings2 size={13} strokeWidth={1.75} /> Configure
                      </button>
                      <StatusDot on={s.plugins[p.key]} />
                      <span className="text-xs text-sub dark:text-slate-500">{s.plugins[p.key] ? 'Enabled' : 'Disabled'}</span>
                    </>
                  ) : (
                    <button className={btnInstall} onClick={() => { s.installPlugin(p.key); s.toast(`${p.name} installed.`); }}>
                      <Plus size={13} strokeWidth={1.75} /> Install
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (tab === 'mcps') {
      return (
        <>
          <div className="mt-4"><McpWarning /></div>
          {mcpCardList.length === 0 && <p className="mt-6 text-sm text-sub dark:text-slate-400">No MCP servers match your search.</p>}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {mcpCardList.map((m) => {
              const server = m.url ? mcpServers.find((x) => x.url === m.url) : undefined;
              const installed = Boolean(server);
              return (
                <div key={m.id} className={cardCls}>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="flex items-center gap-2 font-medium tracking-tight">
                      <Server size={17} strokeWidth={1.75} className="shrink-0 text-cobalt" /> {m.name}
                    </h3>
                    <span className="shrink-0 rounded-full bg-canvas px-2 py-0.5 text-[11px] font-medium text-sub dark:bg-surface dark:text-slate-400">
                      {m.category}
                    </span>
                  </div>
                  <p className="mt-1.5 flex-1 text-sm text-sub dark:text-slate-400">{m.description}</p>
                  {m.url && <p className="mt-2 break-all font-mono text-[11px] text-sub dark:text-slate-500">{m.url}</p>}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {installed && server ? (
                      <>
                        <span className={installedPill}><Check size={13} strokeWidth={1.75} /> Installed</span>
                        <button className={btnSmall} onClick={() => openInspector({ kind: 'mcp', id: server.id })}>
                          <Settings2 size={13} strokeWidth={1.75} /> Configure
                        </button>
                        <StatusDot on={server.enabled} />
                        <span className="text-xs text-sub dark:text-slate-500">{server.enabled ? 'Enabled' : 'Disabled'}</span>
                      </>
                    ) : (
                      <button
                        className={btnInstall}
                        onClick={() => {
                          if (!m.url) {
                            setMcpForm({ name: '', url: '', description: '' });
                            setMcpFormError('');
                            setConnectOpen(true);
                          } else {
                            s.addMcpServer({ name: m.name, url: m.url, description: m.description, enabled: true, curated: true });
                            s.toast(`${m.name} installed. Test the connection from Configure.`);
                          }
                        }}
                      >
                        <Plus size={13} strokeWidth={1.75} /> Install
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      );
    }

    if (skillCards.length === 0) return <p className="mt-6 text-sm text-sub dark:text-slate-400">No skills match your search.</p>;
    return (
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {skillCards.map((skill) => {
          const installed = s.enabledSkillIds.includes(skill.id);
          const active = s.activeSkillId === skill.id;
          return (
            <div key={skill.id} className={`${cardCls} ${active ? '!border-emerald2' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="flex items-center gap-2 font-medium tracking-tight">
                  <Blocks size={16} strokeWidth={1.75} className="shrink-0 text-cobalt" /> {skill.name}
                </h3>
                <span className="flex shrink-0 items-center gap-1">
                  <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] font-medium text-sub dark:bg-surface dark:text-slate-400">
                    {skill.category}
                  </span>
                  {!skill.builtIn && (
                    <button aria-label="Delete skill" className="rounded-md p-1 text-sub hover:text-red-600"
                      onClick={() => { s.deleteCustomSkill(skill.id); s.toast('Skill deleted.'); }}>
                      <Trash2 size={14} strokeWidth={1.75} />
                    </button>
                  )}
                </span>
              </div>
              <p className="mt-1.5 flex-1 text-sm text-sub dark:text-slate-400">{skill.description}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {installed ? (
                  <>
                    <span className={installedPill}><Check size={13} strokeWidth={1.75} /> Installed</span>
                    <button className={btnSmall} onClick={() => openInspector({ kind: 'skill', id: skill.id })}>
                      <Settings2 size={13} strokeWidth={1.75} /> Configure
                    </button>
                    <button
                      className={active
                        ? 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-cobalt px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700'
                        : btnSmall}
                      onClick={() => useSkillInChat(skill.id)}
                    >
                      {active ? 'Active in Chat' : 'Use in Chat'}
                    </button>
                  </>
                ) : (
                  <>
                    <button className={btnInstall} onClick={() => { s.toggleSkill(skill.id); s.toast(`${skill.name} installed.`); }}>
                      <Plus size={13} strokeWidth={1.75} /> Install
                    </button>
                    <button className={btnSmall} onClick={() => useSkillInChat(skill.id)}>Use in Chat</button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  const meta = tabMeta[tab];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6">
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        {/* Left pane */}
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-sub dark:text-slate-400">Store</p>
          <nav className="mt-2 flex gap-1 lg:flex-col">
            {storeTabs.map(({ key, label, icon: Icon, count }) => (
              <button key={key} onClick={() => switchTab(key)}
                className={`flex flex-1 items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-medium lg:flex-none ${
                  tab === key
                    ? 'bg-cobalt text-white'
                    : 'border border-line bg-white hover:bg-canvas dark:border-white/10 dark:bg-elevated dark:hover:bg-surface'
                }`}>
                <Icon size={16} strokeWidth={1.75} />
                <span className="flex-1">{label}</span>
                <span className={`text-xs ${tab === key ? 'text-white/80' : 'text-sub dark:text-slate-500'}`}>{count}</span>
              </button>
            ))}
          </nav>

          <p className="mt-6 px-2 text-[11px] font-semibold uppercase tracking-wider text-sub dark:text-slate-400">Installed</p>
          <div className="relative mt-2">
            <Search size={14} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-sub" />
            <input value={installedQuery} onChange={(e) => setInstalledQuery(e.target.value)}
              placeholder="Search installed…"
              className="w-full rounded-xl border border-line bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-cobalt dark:border-white/10 dark:bg-elevated" />
          </div>
          <div className="mt-2 rounded-2xl border border-line bg-white p-2 shadow-soft dark:border-white/10 dark:bg-elevated">
            {installedGroup('plugins', 'Plugins', installedPlugins.length,
              installedPlugins.filter((p) => iqMatch(p.name)).map((p) => ({
                id: p.key, name: p.name, on: s.plugins[p.key],
                selected: selection?.kind === 'plugin' && selection.key === p.key,
                onClick: () => openInspector({ kind: 'plugin', key: p.key }),
              })))}
            {installedGroup('mcps', 'MCPs', mcpServers.length,
              mcpServers.filter((m) => iqMatch(m.name)).map((m) => ({
                id: m.id, name: m.name, on: m.enabled,
                selected: selection?.kind === 'mcp' && selection.id === m.id,
                onClick: () => openInspector({ kind: 'mcp', id: m.id }),
              })))}
            {installedGroup('skills', 'Skills', installedSkills.length,
              installedSkills.filter((x) => iqMatch(x.name)).map((x) => ({
                id: x.id, name: x.name, on: true,
                selected: selection?.kind === 'skill' && selection.id === x.id,
                onClick: () => openInspector({ kind: 'skill', id: x.id }),
              })))}
          </div>
          <p className="mt-2 px-2 text-xs text-sub dark:text-slate-500">
            Green dot = enabled, gray = disabled. Click an item to configure it.
          </p>
        </aside>

        {/* Right pane */}
        <main className="min-w-0">
          {renderInspector()}

          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-semibold tracking-tight">{meta.title}</h1>
              <p className="mt-1 text-sm text-sub dark:text-slate-400">{meta.sub}</p>
            </div>
            <button className={btnPrimary} onClick={meta.onPrimary}>
              <Plus size={15} strokeWidth={1.75} /> {meta.primary}
            </button>
          </div>

          <div className="relative mt-4">
            <Search size={15} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-sub" />
            <input value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${meta.title.toLowerCase()}…`}
              className="w-full rounded-xl border border-line bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-cobalt dark:border-white/10 dark:bg-elevated" />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {['All', ...categories].map((c) => (
              <button key={c} onClick={() => setCat(c)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                  cat === c
                    ? 'bg-cobalt text-white'
                    : 'border border-line bg-white text-sub hover:bg-canvas dark:border-white/10 dark:bg-elevated dark:text-slate-400'
                }`}>
                {c}
              </button>
            ))}
          </div>

          {renderCards()}
        </main>
      </div>

      {/* Create Plugin modal */}
      {createPluginOpen && (
        <Modal title="Create Plugin" onClose={() => setCreatePluginOpen(false)}>
          <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            <ShieldAlert size={18} strokeWidth={1.75} className="shrink-0" />
            <p>
              For your safety, VaultMind never runs custom plugin code. Arbitrary code could read your API
              keys and stored chats, so plugins are built-in and audited only.
            </p>
          </div>
          <p className="mt-3 text-sm text-sub dark:text-slate-400">
            Want custom behaviour? A prompt-based plugin is a <strong>Skill</strong>: plain instructions that
            turn the model into a specialist — no code, nothing to execute, stored only on this device.
            For live tools and data, connect an MCP server instead.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className={btnPrimary} onClick={() => {
              setCreatePluginOpen(false);
              switchTab('skills');
              setSkillModalOpen(true);
            }}>
              <Blocks size={15} strokeWidth={1.75} /> Create a Skill instead
            </button>
            <button className={btnGhost} onClick={() => setCreatePluginOpen(false)}>Cancel</button>
          </div>
        </Modal>
      )}

      {/* Connect MCP modal */}
      {connectOpen && (
        <Modal title="Connect MCP URL" wide onClose={() => setConnectOpen(false)}>
          <div className="space-y-3">
            <McpWarning />
            <div>
              <label className={labelCls}>Name</label>
              <input className={inputCls} value={mcpForm.name}
                onChange={(e) => setMcpForm({ ...mcpForm, name: e.target.value })}
                placeholder="e.g. My Docs MCP" />
            </div>
            <div>
              <label className={labelCls}>Endpoint URL</label>
              <input className={inputCls} value={mcpForm.url}
                onChange={(e) => setMcpForm({ ...mcpForm, url: e.target.value })}
                placeholder="https://example.com/mcp  (or http://localhost:3000/mcp)" />
            </div>
            <div>
              <label className={labelCls}>Description (optional)</label>
              <input className={inputCls} value={mcpForm.description}
                onChange={(e) => setMcpForm({ ...mcpForm, description: e.target.value })}
                placeholder="What tools does this server expose?" />
            </div>
            {mcpFormError && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {mcpFormError}
              </p>
            )}
            <div className="flex gap-2">
              <button className={btnPrimary} disabled={!mcpForm.url.trim()} onClick={connectMcp}>
                <Plug size={15} strokeWidth={1.75} /> Connect
              </button>
              <button className={btnGhost} onClick={() => setConnectOpen(false)}>Cancel</button>
            </div>
            <p className="text-xs text-sub dark:text-slate-500">
              After connecting, open Configure on the server to run “Test connection” before relying on it.
            </p>
          </div>
        </Modal>
      )}

      {/* Create / Import Skill modal */}
      {skillModalOpen && (
        <Modal title="Create or Import GitHub SKILL.md" wide onClose={() => setSkillModalOpen(false)}>
          <div className="space-y-5">
            <div className="space-y-3">
              <p className="text-sm font-medium">Create a custom skill</p>
              <div><label className={labelCls}>Name</label>
                <input className={inputCls} value={skillForm.name}
                  onChange={(e) => setSkillForm({ ...skillForm, name: e.target.value })} /></div>
              <div><label className={labelCls}>Category</label>
                <select className={inputCls} value={skillForm.category}
                  onChange={(e) => setSkillForm({ ...skillForm, category: e.target.value })}>
                  {[...SKILL_CATEGORIES, 'Custom', 'Imported'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select></div>
              <div><label className={labelCls}>Description</label>
                <input className={inputCls} value={skillForm.description}
                  onChange={(e) => setSkillForm({ ...skillForm, description: e.target.value })} /></div>
              <div><label className={labelCls}>System instructions</label>
                <textarea className={inputCls} rows={6} value={skillForm.instructions}
                  onChange={(e) => setSkillForm({ ...skillForm, instructions: e.target.value })}
                  placeholder="You are a specialist in… Always… Never…" /></div>
              <button className={btnPrimary} disabled={!skillForm.name.trim() || !skillForm.instructions.trim()}
                onClick={() => {
                  s.addCustomSkill({ id: uid(), ...skillForm, builtIn: false });
                  setSkillModalOpen(false);
                  setSkillForm({ name: '', category: 'Custom', description: '', instructions: '' });
                  s.toast('Custom skill saved locally and installed.');
                }}>
                Save Skill
              </button>
            </div>

            <div className="border-t border-line pt-4 dark:border-white/10">
              <label className={labelCls}>Or import a GitHub SKILL.md URL</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input value={importUrl} onChange={(e) => setImportUrl(e.target.value)} className={inputCls}
                  placeholder="https://github.com/owner/repo/blob/main/SKILL.md" />
                <button className={`${btnGhost} shrink-0`} disabled={importing || !importUrl.trim()} onClick={() => void doImport()}>
                  <Download size={15} strokeWidth={1.75} /> {importing ? 'Fetching…' : 'Fetch & Review'}
                </button>
              </div>
              <p className="mt-2 text-xs text-sub dark:text-slate-500">
                Only github.com / raw.githubusercontent.com, max 200KB, parsed as plain text — never executed.
                You review the exact instructions before anything is saved.
              </p>
            </div>
          </div>
        </Modal>
      )}

      {/* Imported skill review modal */}
      {draft && (
        <Modal title="Review Imported Skill Before Enabling" wide onClose={() => setDraft(null)}>
          <div className="mb-3 flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            <ShieldAlert size={18} strokeWidth={1.75} className="shrink-0" />
            <p>Imported skills are instructions from a third party. Read them fully — a skill can tell the model to behave badly. Nothing runs as code.</p>
          </div>
          <p className="text-sm"><strong>{draft.name}</strong> — {draft.description}</p>
          <p className="mt-1 break-all font-mono text-[11px] text-sub dark:text-slate-500">{draft.sourceUrl}</p>
          <pre className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-canvas p-4 font-mono text-xs leading-relaxed dark:bg-surface">
            {draft.instructions}
          </pre>
          <div className="mt-4 flex gap-2">
            <button className={btnPrimary} onClick={() => {
              s.addCustomSkill({
                id: uid(), name: draft.name, category: 'Imported',
                description: draft.description, instructions: draft.instructions, builtIn: false,
              });
              setDraft(null);
              s.toast('Skill saved locally and installed.');
            }}>Save Skill</button>
            <button className={btnGhost} onClick={() => setDraft(null)}>Discard</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
