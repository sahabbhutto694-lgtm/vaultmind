import { useEffect, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Blocks, Check, ChevronDown, ChevronRight, Download, Plug, Plus, Puzzle, Search, Server,
  ShieldAlert, Trash2, Wand2, X, type LucideIcon,
} from 'lucide-react';
import { useStore, allSkills } from '../store/store';
import { Modal, Toggle, StatusDot, btnPrimary, btnGhost, inputCls, labelCls } from '../components/ui';
import { PluginTile, SkillTile, McpTile } from '../components/logos';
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

const PLUGIN_NOTES: Partial<Record<PluginKey, string>> = {
  docReader: 'Attach is always available in chat (images, documents, audio, video). This plugin adds deeper local parsing for .pdf, .csv, .md, .txt and .json — 100% in your browser, never uploaded.',
  artifacts: 'HTML/SVG from the model renders in a hardened sandbox (allow-scripts only, never allow-same-origin), so it cannot reach your keys or storage.',
  mermaid: 'Mermaid code blocks in chat render as clean SVG flowcharts with 1-click SVG download. Rendering and sanitizing happen locally.',
  chatExport: 'Use the export button in the chat header to download the current conversation as clean Markdown or print-ready PDF.',
  structuredOutput: 'When a reply contains a table, JSON or list, download buttons appear under it to save .csv or .json — parsed on your device.',
};

const PLUGIN_DETAIL: Record<PluginKey, { capabilities: string[]; example: string }> = {
  piiShield: {
    capabilities: [
      'Masks emails, IBANs, card numbers and phone numbers before sending',
      'Masks your own custom terms (clients, projects, names)',
      'Restores the original values in the reply, on your device',
      'Runs 100% locally — masking never leaves this browser',
    ],
    example: '“Email anna@example.com about IBAN DE89…” is sent with placeholders instead, and the reply shows the real values again.',
  },
  docReader: {
    capabilities: [
      'Attach .pdf, .csv, .md, .txt or .json files directly in chat',
      'Text is extracted in your browser — files are never uploaded',
      'Ask questions, summaries and comparisons over the document',
    ],
    example: 'Attach invoice.pdf and ask: “What is the total, the due date and the IBAN on this invoice?”',
  },
  artifacts: {
    capabilities: [
      'HTML/SVG from the model renders live next to the chat',
      'Hardened sandbox: allow-scripts only, never allow-same-origin',
      'Rendered code cannot reach your API keys or stored chats',
    ],
    example: 'Ask: “Build a small landing-page mockup for a bakery” and preview it instantly in the canvas.',
  },
  githubReader: {
    capabilities: [
      'Pulls a public repo README and file list into chat context',
      'Ask architecture, onboarding and “where is X?” questions',
      'Public repositories only, fetched browser-direct from GitHub',
    ],
    example: 'Paste https://github.com/owner/repo, load it, then ask: “How is this project structured?”',
  },
  promptOptimizer: {
    capabilities: [
      'Turns a rough prompt into task / context / format / quality sections',
      'Your saved prefix is prepended to every optimized prompt',
      'Runs locally — test it below before using it in chat',
    ],
    example: '“write email to client about late payment” becomes a structured brief with audience, tone and output format.',
  },
  mermaid: {
    capabilities: [
      'Mermaid code blocks render as clean SVG diagrams in chat',
      'Flowcharts, sequence diagrams, timelines and more',
      '1-click SVG download; rendering and sanitizing happen locally',
    ],
    example: 'Ask: “Draw the checkout flow as a Mermaid flowchart” and download the result as SVG.',
  },
  chatExport: {
    capabilities: [
      'Download the current conversation as clean Markdown',
      'Print-ready PDF export from the chat header',
      'Generated on your device — nothing is uploaded to export',
    ],
    example: 'Finish a research chat, hit export in the header, and file the Markdown in your notes.',
  },
  structuredOutput: {
    capabilities: [
      'Detects tables, JSON and lists inside AI replies',
      'Download buttons save them as .csv or .json',
      'Parsing happens locally, straight from the reply text',
    ],
    example: 'Ask for a comparison table of five tools, then download it as CSV for your spreadsheet.',
  },
};

const cardCls =
  'flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-white p-4 text-left shadow-soft transition hover:border-cobalt/40 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/50 dark:border-white/10 dark:bg-elevated dark:hover:border-cobalt/50';
const btnSmall =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium hover:bg-canvas dark:border-white/10 dark:bg-surface dark:hover:bg-elevated';
const btnInstall =
  'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-transparent px-3 py-1.5 text-xs font-medium text-sub transition-colors hover:border-cobalt hover:text-cobalt dark:border-white/20 dark:text-slate-300 dark:hover:border-cobalt dark:hover:text-cobalt';
const btnDarkInstall =
  'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200';
const btnUninstall =
  'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 dark:border-red-500/30 dark:text-red-300 dark:hover:bg-red-500/10';
const installedPill =
  'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald2/30 bg-emerald2/10 px-2.5 py-1 text-xs font-medium text-emerald2';
const installedPillLg =
  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald2/30 bg-emerald2/10 px-3 py-2 text-sm font-medium text-emerald2';

function TileBox({ children, small = false }: { children: ReactNode; small?: boolean }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden ${
        small ? 'h-7 w-7 rounded-lg' : 'h-10 w-10 rounded-xl'
      } [&>*]:!h-full [&>*]:!w-full`}
    >
      {children}
    </span>
  );
}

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
  const [skillTab, setSkillTab] = useState<'overview' | 'instructions'>('overview');

  const [createPluginOpen, setCreatePluginOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [mcpForm, setMcpForm] = useState({ name: '', url: '', description: '' });
  const [mcpFormError, setMcpFormError] = useState('');
  const [skillModalOpen, setSkillModalOpen] = useState(false);
  const [skillForm, setSkillForm] = useState({ name: '', category: 'Custom', description: '', instructions: '' });
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [draft, setDraft] = useState<ImportedSkillDraft | null>(null);

  // Detail-modal local state
  const [repoUrl, setRepoUrl] = useState('');
  const [repoBusy, setRepoBusy] = useState(false);
  const [rawPrompt, setRawPrompt] = useState('');
  const [optimized, setOptimized] = useState('');
  const [mcpDraft, setMcpDraft] = useState({ name: '', url: '', description: '' });
  const [mcpHeader, setMcpHeader] = useState({ name: '', value: '' });
  const [mcpDetailError, setMcpDetailError] = useState('');
  const [probe, setProbe] = useState<{ busy: boolean; result: McpProbeResult | null }>({ busy: false, result: null });

  const skills = allSkills(s);
  const installedPlugins = PLUGIN_CATALOG.filter((p) => s.settings.installedPlugins.includes(p.key));
  const installedSkills = skills.filter((x) => s.enabledSkillIds.includes(x.id));
  const mcpServers = s.settings.mcpServers;

  const mcpCards = useMemo(() => {
    const curatedUrls = new Set(CURATED_MCPS.map((m) => m.url).filter(Boolean));
    const extra = mcpServers
      .filter((m) => !curatedUrls.has(m.url))
      .map((m) => ({ id: 'srv-' + m.id, name: m.name, url: m.url, description: m.description, category: 'Connected' }));
    return [...CURATED_MCPS, ...extra];
  }, [mcpServers]);

  const selectedPlugin = selection?.kind === 'plugin' ? PLUGIN_CATALOG.find((p) => p.key === selection.key) : undefined;
  const selectedSkill = selection?.kind === 'skill' ? skills.find((x) => x.id === selection.id) : undefined;
  const selectedMcpCard = selection?.kind === 'mcp' ? mcpCards.find((m) => m.id === selection.id) : undefined;
  const resolveMcpServer = (id: string) => {
    const card = mcpCards.find((m) => m.id === id);
    return (
      mcpServers.find((m) => m.id === id) ??
      (id.startsWith('srv-') ? mcpServers.find((m) => m.id === id.slice(4)) : undefined) ??
      (card?.url ? mcpServers.find((m) => m.url === card.url) : undefined)
    );
  };
  const selectedMcp = selection?.kind === 'mcp' ? resolveMcpServer(selection.id) : undefined;

  useEffect(() => {
    if (!selection) return;
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelection(null); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [selection]);

  function switchTab(next: Tab) {
    setTab(next);
    setCat('All');
    setQuery('');
  }

  function openDetail(sel: Exclude<Selection, null>) {
    if (sel.kind === 'mcp') {
      const card = mcpCards.find((m) => m.id === sel.id);
      const server = resolveMcpServer(sel.id);
      setMcpDraft(
        server
          ? { name: server.name, url: server.url, description: server.description }
          : card && card.url
            ? { name: card.name, url: card.url, description: card.description }
            : { name: '', url: '', description: '' },
      );
      setMcpHeader({ name: '', value: '' });
      setMcpDetailError('');
      setProbe({ busy: false, result: null });
    }
    setSkillTab('overview');
    setSelection(sel);
  }

  // ---- Catalog data ----
  const q = query.trim().toLowerCase();
  const matches = (name: string, desc: string, category: string) =>
    (cat === 'All' || category === cat) &&
    (!q || name.toLowerCase().includes(q) || desc.toLowerCase().includes(q) || category.toLowerCase().includes(q));

  const pluginCards = PLUGIN_CATALOG.filter((p) => matches(p.name, p.desc, p.category));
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
      if (mcpHeader.name.trim() && mcpHeader.value.trim()) {
        // Session-only auth header: used for this probe, never saved.
        const target = validateMcpUrl(mcpDraft.url);
        const res = await fetch(target, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, text/event-stream',
            [mcpHeader.name.trim()]: mcpHeader.value.trim(),
          },
          body: JSON.stringify({
            jsonrpc: '2.0', id: 1, method: 'initialize',
            params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'VaultMind', version: '1.5.0' } },
          }),
        });
        const text = await res.text().catch(() => '');
        if (res.status === 401 || res.status === 403) {
          setProbe({ busy: false, result: { ok: false, detail: `Endpoint reachable but rejected the header (HTTP ${res.status}).` } });
        } else if (!res.ok) {
          setProbe({ busy: false, result: { ok: false, detail: `Endpoint answered HTTP ${res.status}.` } });
        } else {
          const nameMatch = text.match(/"name"\s*:\s*"([^"]+)"/);
          setProbe({ busy: false, result: { ok: true, detail: nameMatch ? `Connected — server reports "${nameMatch[1]}".` : 'Connected — initialize handshake answered.' } });
        }
      } else {
        setProbe({ busy: false, result: await probeMcpEndpoint(mcpDraft.url) });
      }
    } catch (e) {
      setProbe({ busy: false, result: { ok: false, detail: e instanceof Error ? e.message : 'Invalid URL.' } });
    }
  }

  function saveMcpDraft() {
    if (!selectedMcp) return;
    try {
      const url = validateMcpUrl(mcpDraft.url);
      s.updateMcpServer(selectedMcp.id, { name: mcpDraft.name.trim() || selectedMcp.name, url, description: mcpDraft.description.trim() });
      setMcpDetailError('');
      s.toast('MCP server updated.');
    } catch (e) {
      setMcpDetailError(e instanceof Error ? e.message : 'Could not save.');
    }
  }

  function installMcpFromDetail() {
    try {
      const url = validateMcpUrl(mcpDraft.url);
      const name = mcpDraft.name.trim() || selectedMcpCard?.name || 'Custom MCP';
      s.addMcpServer({
        name,
        url,
        description: mcpDraft.description.trim() || selectedMcpCard?.description || '',
        enabled: true,
        curated: Boolean(selectedMcpCard && CURATED_MCPS.some((c) => c.id === selectedMcpCard.id)),
      });
      setMcpDetailError('');
      s.toast(`${name} installed. Test the connection below before relying on it.`);
    } catch (e) {
      setMcpDetailError(e instanceof Error ? e.message : 'Could not install that MCP server.');
    }
  }

  function useSkillInChat(id: string) {
    if (!s.enabledSkillIds.includes(id)) s.toggleSkill(id);
    s.setActiveSkill(id);
    navigate('/');
  }

  function installSelection() {
    if (!selection) return;
    if (selection.kind === 'plugin' && selectedPlugin) {
      s.installPlugin(selection.key);
      s.toast(`${selectedPlugin.name} installed.`);
    } else if (selection.kind === 'mcp') {
      installMcpFromDetail();
    } else if (selection.kind === 'skill' && selectedSkill) {
      if (!s.enabledSkillIds.includes(selection.id)) s.toggleSkill(selection.id);
      s.toast(`${selectedSkill.name} installed.`);
    }
  }

  function uninstallSelection() {
    if (!selection) return;
    if (selection.kind === 'plugin' && selectedPlugin) {
      s.uninstallPlugin(selection.key);
      s.toast(`${selectedPlugin.name} uninstalled.`);
    } else if (selection.kind === 'mcp' && selectedMcp) {
      const staysInCatalog = Boolean(selectedMcpCard && CURATED_MCPS.some((c) => c.id === selectedMcpCard.id));
      s.removeMcpServer(selectedMcp.id);
      s.toast(`${selectedMcp.name} uninstalled.`);
      if (!staysInCatalog) setSelection(null);
    } else if (selection.kind === 'skill' && selectedSkill) {
      if (s.enabledSkillIds.includes(selection.id)) s.toggleSkill(selection.id);
      if (s.activeSkillId === selection.id) s.setActiveSkill(null);
      s.toast(`${selectedSkill.name} uninstalled.`);
    }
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
          className="flex w-full items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-sub hover:bg-canvas dark:text-slate-400 dark:hover:bg-surface"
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

  // ---- Detail modal pieces ----
  function infoPanel(category: string, desc: string, capabilities: string[], example: string) {
    return (
      <div className="rounded-2xl border border-cobalt/10 bg-cobalt/[.06] p-4 dark:border-cobalt/20 dark:bg-cobalt/10">
        <div className="flex items-center justify-between gap-2">
          <h3 className={labelCls + ' !mb-0'}>Description</h3>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-medium text-sub dark:bg-white/10 dark:text-slate-300">
            {category}
          </span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-sub dark:text-slate-300">{desc}</p>

        <h3 className={labelCls + ' mt-5'}>Capabilities</h3>
        <ul className="space-y-1.5">
          {capabilities.map((c) => (
            <li key={c} className="flex gap-2 text-sm text-sub dark:text-slate-300">
              <Check size={15} strokeWidth={2} className="mt-0.5 shrink-0 text-emerald2" />
              <span>{c}</span>
            </li>
          ))}
        </ul>

        <h3 className={labelCls + ' mt-5'}>Example</h3>
        <p className="rounded-xl bg-white/70 px-3 py-2.5 text-sm italic leading-relaxed text-sub dark:bg-white/5 dark:text-slate-300">
          {example}
        </p>
      </div>
    );
  }

  function enabledRow(installed: boolean, on: boolean, onToggle: (v: boolean) => void, name: string) {
    if (!installed) {
      return (
        <p className="mb-4 rounded-xl bg-canvas px-3 py-2.5 text-xs leading-relaxed text-sub dark:bg-surface dark:text-slate-400">
          Not installed yet — settings below are saved on this device and apply as soon as you install.
        </p>
      );
    }
    return (
      <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-canvas px-3 py-2.5 dark:bg-surface">
        <span className="text-sm font-medium">{on ? 'Enabled' : 'Disabled'}</span>
        <Toggle on={on} onChange={onToggle} label={name} />
      </div>
    );
  }

  function pluginSettings() {
    if (!selectedPlugin) return null;
    const key = selectedPlugin.key;
    const installed = s.settings.installedPlugins.includes(key);
    return (
      <div className="rounded-2xl border border-line p-4 dark:border-white/10">
        <h3 className="mb-3 text-sm font-semibold tracking-tight">Plugin settings</h3>
        {enabledRow(installed, s.plugins[key], (v) => s.setPlugin(key, v), selectedPlugin.name)}

        {key === 'piiShield' && (
          <div>
            <label className={labelCls}>Custom terms to always mask (comma separated)</label>
            <input className={inputCls} value={s.settings.customPiiTerms}
              onChange={(e) => s.setSettings({ customPiiTerms: e.target.value })}
              placeholder="e.g. Acme GmbH, Anna Schmidt, Project Falcon" />
            <p className="mt-2 text-xs leading-relaxed text-sub dark:text-slate-500">
              These become [CLIENT_1], [CLIENT_2]… before sending and are restored in the reply. Stored only on this device.
            </p>
          </div>
        )}

        {key === 'githubReader' && (
          <div>
            <label className={labelCls}>Load a public repo into a new chat</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input className={inputCls} value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/owner/repo" />
              <button className={`${btnGhost} shrink-0 whitespace-nowrap`} disabled={repoBusy || !repoUrl.trim()} onClick={() => void loadRepo()}>
                {repoBusy ? 'Loading…' : 'Load into new chat'}
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-sub dark:text-slate-500">
              Pulls the README and file list from the public GitHub API into chat context. Public repos only.
            </p>
          </div>
        )}

        {key === 'promptOptimizer' && (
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
              <button className={`${btnGhost} mt-2 whitespace-nowrap`} disabled={!rawPrompt.trim()}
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

        {PLUGIN_NOTES[key] && (
          <p className="text-sm leading-relaxed text-sub dark:text-slate-400">{PLUGIN_NOTES[key]}</p>
        )}
        {!PLUGIN_NOTES[key] && !['piiShield', 'githubReader', 'promptOptimizer'].includes(key) && (
          <p className="text-sm text-sub dark:text-slate-400">No extra settings — install it and use the toggle above to enable or disable.</p>
        )}
      </div>
    );
  }

  function mcpSettings() {
    const installed = Boolean(selectedMcp);
    return (
      <div className="rounded-2xl border border-line p-4 dark:border-white/10">
        <h3 className="mb-3 text-sm font-semibold tracking-tight">MCP settings</h3>
        {enabledRow(
          installed,
          selectedMcp?.enabled ?? false,
          (v) => { if (selectedMcp) s.updateMcpServer(selectedMcp.id, { enabled: v }); },
          selectedMcp?.name ?? selectedMcpCard?.name ?? 'MCP server',
        )}
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Name</label>
            <input className={inputCls} value={mcpDraft.name}
              onChange={(e) => setMcpDraft({ ...mcpDraft, name: e.target.value })}
              placeholder="e.g. My Docs MCP" />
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
              onChange={(e) => setMcpDraft({ ...mcpDraft, description: e.target.value })}
              placeholder="What tools does this server expose?" />
          </div>
          <div>
            <label className={labelCls}>Auth header (optional, session only)</label>
            <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr]">
              <input className={inputCls} value={mcpHeader.name}
                onChange={(e) => setMcpHeader({ ...mcpHeader, name: e.target.value })}
                placeholder="Authorization" />
              <input className={inputCls} type="password" value={mcpHeader.value}
                onChange={(e) => setMcpHeader({ ...mcpHeader, value: e.target.value })}
                placeholder="Bearer …" autoComplete="off" />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-sub dark:text-slate-500">
              Used only when you press “Test connection” in this session — never saved to disk.
            </p>
          </div>
          {mcpDetailError && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
              {mcpDetailError}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {installed && (
              <button className={`${btnPrimary} whitespace-nowrap`} onClick={saveMcpDraft}>Save changes</button>
            )}
            <button className={`${btnGhost} whitespace-nowrap`} disabled={probe.busy || !mcpDraft.url.trim()} onClick={() => void testMcp()}>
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
      </div>
    );
  }

  function mcpDetailInfo() {
    const id = selectedMcpCard?.id ?? '';
    if (id === 'mcp-github') {
      return {
        capabilities: [
          'Official GitHub remote MCP server, connected browser-direct',
          'Tools for repositories, issues and pull requests',
          'Authentication is handled on the GitHub side',
        ],
        example: '“List open pull requests in my repo and summarise what each one changes.”',
      };
    }
    if (id === 'mcp-localhost') {
      return {
        capabilities: [
          'Bridge to tools running on your own machine',
          'Filesystem and local-tool access stays on your device',
          'http:// is allowed for localhost endpoints only',
        ],
        example: '“Search my local project folder for TODO comments and group them by file.”',
      };
    }
    return {
      capabilities: [
        'Any Streamable-HTTP / SSE MCP server you run or trust',
        'Tools are exposed to your chats as callable functions',
        'Connected directly from your browser — no proxy in between',
      ],
      example: '“Use the connected tools to look this up, then cite what you found.”',
    };
  }

  function renderDetailModal() {
    if (!selection) return null;

    let section = '';
    let name = '';
    let tile: ReactNode = null;
    let installed = false;
    let body: ReactNode = null;

    if (selection.kind === 'plugin') {
      if (!selectedPlugin) return null;
      section = 'Plugins';
      name = selectedPlugin.name;
      tile = <PluginTile pluginKey={selectedPlugin.key} size={28} />;
      installed = s.settings.installedPlugins.includes(selectedPlugin.key);
      const detail = PLUGIN_DETAIL[selectedPlugin.key];
      body = (
        <div className="grid items-start gap-4 md:grid-cols-2">
          {infoPanel(selectedPlugin.category, selectedPlugin.desc, detail.capabilities, detail.example)}
          {pluginSettings()}
        </div>
      );
    } else if (selection.kind === 'mcp') {
      if (!selectedMcpCard && !selectedMcp) return null;
      section = 'MCPs';
      name = selectedMcp?.name ?? selectedMcpCard?.name ?? 'MCP Server';
      tile = <McpTile size={28} />;
      installed = Boolean(selectedMcp);
      const category = selectedMcpCard?.category ?? (selectedMcp?.curated ? 'Curated MCP' : 'Custom MCP');
      const desc = selectedMcp?.description || selectedMcpCard?.description || 'A Model Context Protocol endpoint your chats can call as tools.';
      const detail = mcpDetailInfo();
      body = (
        <div className="grid items-start gap-4 md:grid-cols-2">
          {infoPanel(category, desc, detail.capabilities, detail.example)}
          {mcpSettings()}
        </div>
      );
    } else {
      if (!selectedSkill) return null;
      section = 'Skills';
      name = selectedSkill.name;
      tile = <SkillTile category={selectedSkill.category} size={28} />;
      installed = s.enabledSkillIds.includes(selectedSkill.id);
      const source = selectedSkill.builtIn
        ? 'VaultMind (built-in)'
        : selectedSkill.category === 'Imported'
          ? 'Imported from GitHub — stored locally'
          : 'You (custom skill, stored locally)';
      const skillMd = `---\nname: ${selectedSkill.name}\ndescription: ${selectedSkill.description}\n---\n\n${selectedSkill.instructions}`;
      body = (
        <div>
          <div className="flex gap-5 border-b border-line dark:border-white/10" role="tablist" aria-label="Skill details">
            {(['overview', 'instructions'] as const).map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={skillTab === t}
                onClick={() => setSkillTab(t)}
                className={`-mb-px whitespace-nowrap border-b-2 px-1 pb-2.5 text-sm font-medium capitalize transition ${
                  skillTab === t
                    ? 'border-cobalt text-cobalt'
                    : 'border-transparent text-sub hover:border-slate-300 hover:text-inherit dark:text-slate-400 dark:hover:border-white/30'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {skillTab === 'overview' ? (
            <div className="pt-4">
              <p className="text-sm leading-relaxed text-sub dark:text-slate-300">{selectedSkill.description}</p>
              <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-canvas px-3 py-2.5 dark:bg-surface">
                  <dt className={labelCls + ' !mb-1'}>Category</dt>
                  <dd className="text-sm font-medium">{selectedSkill.category}</dd>
                </div>
                <div className="rounded-xl bg-canvas px-3 py-2.5 dark:bg-surface">
                  <dt className={labelCls + ' !mb-1'}>Author / Source</dt>
                  <dd className="text-sm font-medium">{source}</dd>
                </div>
                <div className="rounded-xl bg-canvas px-3 py-2.5 dark:bg-surface">
                  <dt className={labelCls + ' !mb-1'}>Status</dt>
                  <dd className="text-sm font-medium">
                    {installed ? (s.activeSkillId === selectedSkill.id ? 'Installed · Active in Chat' : 'Installed') : 'Not installed'}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-xs leading-relaxed text-sub dark:text-slate-500">
                Plain instructions only — nothing runs as code. Stored on this device.
              </p>
              {!selectedSkill.builtIn && (
                <button
                  className={`${btnSmall} mt-4 !border-red-200 text-red-600 hover:!bg-red-50 dark:!border-red-500/30 dark:hover:!bg-red-500/10`}
                  onClick={() => {
                    s.deleteCustomSkill(selectedSkill.id);
                    setSelection(null);
                    s.toast('Skill deleted.');
                  }}
                >
                  <Trash2 size={13} strokeWidth={1.75} /> Delete skill
                </button>
              )}
            </div>
          ) : (
            <div className="pt-4">
              <label className={labelCls}>SKILL.md preview (read-only)</label>
              <pre className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap rounded-xl bg-canvas p-4 font-mono text-xs leading-relaxed dark:bg-surface">
                {skillMd}
              </pre>
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        onClick={() => setSelection(null)}
        role="dialog"
        aria-modal="true"
        aria-label={name}
      >
        <div
          className="vm-modal max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-soft dark:border-white/10 dark:bg-elevated sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center gap-3">
            <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-2">
              <span className="shrink-0 whitespace-nowrap text-sm text-sub dark:text-slate-400">{section}</span>
              <span className="shrink-0 text-sm text-sub dark:text-slate-500">/</span>
              <TileBox small>{tile}</TileBox>
              <h2 className="min-w-0 truncate text-base font-semibold tracking-tight">{name}</h2>
            </nav>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              {installed ? (
                <>
                  <span className={installedPillLg}><Check size={15} strokeWidth={2} /> Installed</span>
                  {selection.kind === 'skill' && selectedSkill && (
                    <button
                      className={`${btnPrimary} whitespace-nowrap !px-3.5 !py-2`}
                      onClick={() => useSkillInChat(selectedSkill.id)}
                    >
                      {s.activeSkillId === selectedSkill.id ? 'Active in Chat' : 'Use in Chat'}
                    </button>
                  )}
                  <button className={btnUninstall} onClick={uninstallSelection}>Uninstall</button>
                </>
              ) : (
                <button className={btnDarkInstall} onClick={installSelection}>
                  <Plus size={15} strokeWidth={2} /> Install
                </button>
              )}
              <button
                aria-label="Close"
                onClick={() => setSelection(null)}
                className="shrink-0 rounded-lg p-1.5 text-sub hover:bg-canvas dark:hover:bg-surface"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            </div>
          </div>

          <div className="mt-5">{body}</div>
        </div>
      </div>
    );
  }

  // ---- Catalog cards ----
  function catalogCard(opts: {
    id: string;
    tile: ReactNode;
    title: string;
    desc: string;
    installed: boolean;
    active?: boolean;
    onOpen: () => void;
    onInstall: () => void;
    extra?: ReactNode;
  }) {
    const onKeyDown = (e: ReactKeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        opts.onOpen();
      }
    };
    return (
      <div
        key={opts.id}
        role="button"
        tabIndex={0}
        aria-label={`View ${opts.title}`}
        onClick={opts.onOpen}
        onKeyDown={onKeyDown}
        className={`${cardCls} ${opts.active ? '!border-emerald2' : ''}`}
      >
        <TileBox>{opts.tile}</TileBox>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium tracking-tight">{opts.title}</h3>
          <p className="mt-0.5 line-clamp-2 text-sm leading-snug text-sub dark:text-slate-400">{opts.desc}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {opts.extra}
          {opts.installed ? (
            <span className={installedPill}><Check size={13} strokeWidth={2} /> Installed</span>
          ) : (
            <button
              className={btnInstall}
              onClick={(e) => { e.stopPropagation(); opts.onInstall(); }}
            >
              <Plus size={13} strokeWidth={1.75} /> Install
            </button>
          )}
        </div>
      </div>
    );
  }

  function renderCards() {
    if (tab === 'plugins') {
      if (pluginCards.length === 0) return <p className="mt-6 text-sm text-sub dark:text-slate-400">No plugins match your search.</p>;
      return (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {pluginCards.map((p) =>
            catalogCard({
              id: p.key,
              tile: <PluginTile pluginKey={p.key} />,
              title: p.name,
              desc: p.desc,
              installed: s.settings.installedPlugins.includes(p.key),
              onOpen: () => openDetail({ kind: 'plugin', key: p.key }),
              onInstall: () => { s.installPlugin(p.key); s.toast(`${p.name} installed.`); },
            }),
          )}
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
              return catalogCard({
                id: m.id,
                tile: <McpTile />,
                title: m.name,
                desc: m.description,
                installed: Boolean(server),
                onOpen: () => openDetail({ kind: 'mcp', id: m.id }),
                onInstall: () => {
                  if (!m.url) {
                    openDetail({ kind: 'mcp', id: m.id });
                  } else {
                    s.addMcpServer({ name: m.name, url: m.url, description: m.description, enabled: true, curated: true });
                    s.toast(`${m.name} installed. Open it to test the connection.`);
                  }
                },
              });
            })}
          </div>
        </>
      );
    }

    if (skillCards.length === 0) return <p className="mt-6 text-sm text-sub dark:text-slate-400">No skills match your search.</p>;
    return (
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {skillCards.map((skill) =>
          catalogCard({
            id: skill.id,
            tile: <SkillTile category={skill.category} />,
            title: skill.name,
            desc: skill.description,
            installed: s.enabledSkillIds.includes(skill.id),
            active: s.activeSkillId === skill.id,
            onOpen: () => openDetail({ kind: 'skill', id: skill.id }),
            onInstall: () => { s.toggleSkill(skill.id); s.toast(`${skill.name} installed.`); },
            extra: !skill.builtIn ? (
              <button
                aria-label="Delete skill"
                className="shrink-0 rounded-md p-1 text-sub hover:text-red-600"
                onClick={(e) => { e.stopPropagation(); s.deleteCustomSkill(skill.id); s.toast('Skill deleted.'); }}
              >
                <Trash2 size={14} strokeWidth={1.75} />
              </button>
            ) : undefined,
          }),
        )}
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
                className={`flex flex-1 items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-sm font-medium lg:flex-none ${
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
                onClick: () => openDetail({ kind: 'plugin', key: p.key }),
              })))}
            {installedGroup('mcps', 'MCPs', mcpServers.length,
              mcpServers.filter((m) => iqMatch(m.name)).map((m) => ({
                id: m.id, name: m.name, on: m.enabled,
                selected: selection?.kind === 'mcp' && resolveMcpServer(selection.id)?.id === m.id,
                onClick: () => openDetail({ kind: 'mcp', id: m.id }),
              })))}
            {installedGroup('skills', 'Skills', installedSkills.length,
              installedSkills.filter((x) => iqMatch(x.name)).map((x) => ({
                id: x.id, name: x.name, on: true,
                selected: selection?.kind === 'skill' && selection.id === x.id,
                onClick: () => openDetail({ kind: 'skill', id: x.id }),
              })))}
          </div>
          <p className="mt-2 px-2 text-xs text-sub dark:text-slate-500">
            Green dot = enabled, gray = disabled. Click an item to view and configure it.
          </p>
        </aside>

        {/* Right pane */}
        <main className="min-w-0">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-semibold tracking-tight">{meta.title}</h1>
              <p className="mt-1 text-sm text-sub dark:text-slate-400">{meta.sub}</p>
            </div>
            <button className={`${btnPrimary} whitespace-nowrap`} onClick={meta.onPrimary}>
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
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium ${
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

      {/* Detail modal */}
      {renderDetailModal()}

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
            <button className={`${btnPrimary} whitespace-nowrap`} onClick={() => {
              setCreatePluginOpen(false);
              switchTab('skills');
              setSkillModalOpen(true);
            }}>
              <Blocks size={15} strokeWidth={1.75} /> Create a Skill instead
            </button>
            <button className={`${btnGhost} whitespace-nowrap`} onClick={() => setCreatePluginOpen(false)}>Cancel</button>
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
            <div className="flex flex-wrap gap-2">
              <button className={`${btnPrimary} whitespace-nowrap`} disabled={!mcpForm.url.trim()} onClick={connectMcp}>
                <Plug size={15} strokeWidth={1.75} /> Connect
              </button>
              <button className={`${btnGhost} whitespace-nowrap`} onClick={() => setConnectOpen(false)}>Cancel</button>
            </div>
            <p className="text-xs text-sub dark:text-slate-500">
              After connecting, open the server from Installed to run “Test connection” before relying on it.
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
                  onChange={(e) => setSkillForm({ ...skillForm, name: e.target.value })}
                  placeholder="e.g. Invoice Email Writer" /></div>
              <div><label className={labelCls}>Category</label>
                <select className={inputCls} value={skillForm.category}
                  onChange={(e) => setSkillForm({ ...skillForm, category: e.target.value })}>
                  {[...SKILL_CATEGORIES, 'Custom', 'Imported'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select></div>
              <div><label className={labelCls}>Description</label>
                <input className={inputCls} value={skillForm.description}
                  onChange={(e) => setSkillForm({ ...skillForm, description: e.target.value })}
                  placeholder="e.g. Writes polite payment-reminder emails for freelancers." /></div>
              <div><label className={labelCls}>System instructions</label>
                <textarea className={inputCls} rows={6} value={skillForm.instructions}
                  onChange={(e) => setSkillForm({ ...skillForm, instructions: e.target.value })}
                  placeholder="You are a specialist in… Always… Never…" /></div>
              <button className={`${btnPrimary} whitespace-nowrap`} disabled={!skillForm.name.trim() || !skillForm.instructions.trim()}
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
                <button className={`${btnGhost} shrink-0 whitespace-nowrap`} disabled={importing || !importUrl.trim()} onClick={() => void doImport()}>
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
          <div className="mt-4 flex flex-wrap gap-2">
            <button className={`${btnPrimary} whitespace-nowrap`} onClick={() => {
              s.addCustomSkill({
                id: uid(), name: draft.name, category: 'Imported',
                description: draft.description, instructions: draft.instructions, builtIn: false,
              });
              setDraft(null);
              s.toast('Skill saved locally and installed.');
            }}>Save Skill</button>
            <button className={`${btnGhost} whitespace-nowrap`} onClick={() => setDraft(null)}>Discard</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
