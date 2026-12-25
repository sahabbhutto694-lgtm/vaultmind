import { useEffect, useState } from 'react';
import { HashRouter, Routes, Route, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  MessageSquare, Scale, Blocks, Puzzle, KeyRound, Plus, Search, FolderPlus,
  Trash2, Sun, Moon, ShieldCheck, X, Crown, BookMarked, PanelLeft,
} from 'lucide-react';
import { useStore } from './store/store';
import { Modal, Toasts, ArtifactFrame, btnPrimary, btnGhost, inputCls, labelCls } from './components/ui';
import ChatView from './views/ChatView';
import CompareView from './views/CompareView';
import SkillsHubView from './views/SkillsHubView';
import PluginsView from './views/PluginsView';
import SettingsVaultView from './views/SettingsVaultView';

const NAV = [
  { to: '/', label: 'Chat', icon: MessageSquare },
  { to: '/compare', label: 'Compare', icon: Scale },
  { to: '/skills', label: 'Skills Hub', icon: Blocks },
  { to: '/plugins', label: 'Plugins', icon: Puzzle },
  { to: '/vault', label: 'API Vault', icon: KeyRound },
];

function Sidebar() {
  const s = useStore();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [folderOpen, setFolderOpen] = useState(false);
  const [folderForm, setFolderForm] = useState({ name: '', instructions: '' });
  const [promptOpen, setPromptOpen] = useState(false);
  const [promptForm, setPromptForm] = useState({ title: '', body: '' });

  const chats = s.chats.filter((c) =>
    c.title.toLowerCase().includes(query.toLowerCase()) ||
    c.messages.some((m) => m.content.toLowerCase().includes(query.toLowerCase())));

  return (
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[250px] flex-col border-r border-line bg-white transition-transform dark:border-white/10 dark:bg-surface md:static md:translate-x-0 ${s.sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="flex h-14 items-center gap-2 px-4">
        <img src="./icon.svg" alt="" className="h-7 w-7 rounded-lg" />
        <span className="font-semibold tracking-tight">VaultMind</span>
        <button className="ml-auto rounded-lg p-1.5 text-sub hover:bg-canvas dark:hover:bg-elevated md:hidden"
          aria-label="Close sidebar" onClick={() => s.setSidebarOpen(false)}>
          <X size={17} strokeWidth={1.75} />
        </button>
      </div>

      <div className="px-3">
        <button className={`${btnPrimary} w-full`} onClick={() => { s.newChat(); navigate('/'); s.setSidebarOpen(false); }}>
          <Plus size={15} strokeWidth={1.75} /> New Chat
        </button>
        <div className="relative mt-2">
          <Search size={14} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-sub" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search chats"
            className="w-full rounded-xl border border-line bg-canvas py-2 pl-8 pr-3 text-sm outline-none focus:border-cobalt dark:border-white/10 dark:bg-elevated" />
        </div>
      </div>

      <nav className="mt-3 space-y-0.5 px-3">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} onClick={() => s.setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm ${isActive ? 'bg-cobalt/10 font-medium text-cobalt' : 'text-sub hover:bg-canvas dark:text-slate-400 dark:hover:bg-elevated'}`}>
            <Icon size={16} strokeWidth={1.75} /> {label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-4 flex items-center justify-between px-4">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-sub dark:text-slate-500">Project Folders</span>
        <button aria-label="New folder" className="text-sub hover:text-cobalt" onClick={() => setFolderOpen(true)}>
          <FolderPlus size={15} strokeWidth={1.75} />
        </button>
      </div>
      <div className="px-3">
        {s.folders.map((f) => (
          <div key={f.id} className="group flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm hover:bg-canvas dark:hover:bg-elevated">
            <button className="flex-1 truncate text-left" onClick={() => { s.newChat(f.id); navigate('/'); }}>
              {f.name}
            </button>
            <button aria-label="Delete folder" className="hidden text-sub hover:text-red-600 group-hover:block"
              onClick={() => s.deleteFolder(f.id)}>
              <Trash2 size={13} strokeWidth={1.75} />
            </button>
          </div>
        ))}
        {s.folders.length === 0 && <p className="px-3 py-1 text-xs text-sub dark:text-slate-500">Folders carry their own system instructions.</p>}
      </div>

      <div className="mt-3 flex items-center justify-between px-4">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-sub dark:text-slate-500">Prompt Library</span>
        <button aria-label="Save prompt" className="text-sub hover:text-cobalt" onClick={() => setPromptOpen(true)}>
          <BookMarked size={15} strokeWidth={1.75} />
        </button>
      </div>
      <div className="px-3">
        {s.prompts.map((p) => (
          <div key={p.id} className="group flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm hover:bg-canvas dark:hover:bg-elevated">
            <button className="flex-1 truncate text-left" title={p.body}
              onClick={() => { void navigator.clipboard?.writeText(p.body); s.toast('Prompt copied — paste it in chat.'); }}>
              {p.title}
            </button>
            <button aria-label="Delete prompt" className="hidden text-sub hover:text-red-600 group-hover:block"
              onClick={() => s.deletePrompt(p.id)}>
              <Trash2 size={13} strokeWidth={1.75} />
            </button>
          </div>
        ))}
      </div>

      <div className="mt-3 px-4">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-sub dark:text-slate-500">Chats</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        {chats.map((c) => (
          <div key={c.id} className={`group flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${c.id === s.activeChatId ? 'bg-canvas font-medium dark:bg-elevated' : 'hover:bg-canvas dark:hover:bg-elevated'}`}>
            <button className="flex-1 truncate text-left"
              onClick={() => { s.setActiveChat(c.id); navigate('/'); s.setSidebarOpen(false); }}>
              {c.title}
            </button>
            <button aria-label="Delete chat" className="hidden text-sub hover:text-red-600 group-hover:block"
              onClick={() => s.deleteChat(c.id)}>
              <Trash2 size={13} strokeWidth={1.75} />
            </button>
          </div>
        ))}
        {chats.length === 0 && <p className="px-3 py-2 text-xs text-sub dark:text-slate-500">No chats yet.</p>}
      </div>

      <div className="border-t border-line p-3 dark:border-white/10">
        <div className="flex items-center gap-2 rounded-xl bg-emerald2/10 px-3 py-2 text-xs font-medium text-emerald2">
          <ShieldCheck size={14} strokeWidth={1.75} /> 100% Local · GDPR-Safe
        </div>
      </div>

      {folderOpen && (
        <Modal title="New Project Folder" onClose={() => setFolderOpen(false)}>
          <div className="space-y-3">
            <div><label className={labelCls}>Name</label>
              <input className={inputCls} value={folderForm.name} onChange={(e) => setFolderForm({ ...folderForm, name: e.target.value })} /></div>
            <div><label className={labelCls}>Folder system instructions</label>
              <textarea className={inputCls} rows={4} value={folderForm.instructions}
                onChange={(e) => setFolderForm({ ...folderForm, instructions: e.target.value })}
                placeholder="Applied to every chat in this folder…" /></div>
            <button className={btnPrimary} disabled={!folderForm.name.trim()} onClick={() => {
              s.addFolder(folderForm.name.trim(), folderForm.instructions);
              setFolderOpen(false); setFolderForm({ name: '', instructions: '' });
            }}>Create folder</button>
          </div>
        </Modal>
      )}
      {promptOpen && (
        <Modal title="Save Prompt" onClose={() => setPromptOpen(false)}>
          <div className="space-y-3">
            <div><label className={labelCls}>Title</label>
              <input className={inputCls} value={promptForm.title} onChange={(e) => setPromptForm({ ...promptForm, title: e.target.value })} /></div>
            <div><label className={labelCls}>Prompt</label>
              <textarea className={inputCls} rows={5} value={promptForm.body}
                onChange={(e) => setPromptForm({ ...promptForm, body: e.target.value })} /></div>
            <button className={btnPrimary} disabled={!promptForm.title.trim() || !promptForm.body.trim()} onClick={() => {
              s.addPrompt(promptForm.title.trim(), promptForm.body);
              setPromptOpen(false); setPromptForm({ title: '', body: '' });
            }}>Save prompt</button>
          </div>
        </Modal>
      )}
    </aside>
  );
}

function Header() {
  const s = useStore();
  const location = useLocation();
  const title = NAV.find((n) => n.to === location.pathname)?.label ?? 'VaultMind';
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-white/80 px-4 backdrop-blur dark:border-white/10 dark:bg-surface/80">
      <button className="rounded-lg p-2 text-sub hover:bg-canvas dark:hover:bg-elevated md:hidden"
        aria-label="Open sidebar" onClick={() => s.setSidebarOpen(true)}>
        <PanelLeft size={18} strokeWidth={1.75} />
      </button>
      <h1 className="font-semibold tracking-tight">{title}</h1>
      {s.settings.demoMode && (
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
          DEMO MODE
        </span>
      )}
      <div className="ml-auto flex items-center gap-1.5">
        <button onClick={() => s.setProOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white dark:bg-elevated dark:ring-1 dark:ring-white/15">
          <Crown size={13} strokeWidth={1.75} /> Pro €29 once
        </button>
        <button aria-label="Toggle theme" className="rounded-lg p-2 text-sub hover:bg-canvas dark:hover:bg-elevated"
          onClick={() => s.setTheme(s.theme === 'dark' ? 'light' : 'dark')}>
          {s.theme === 'dark' ? <Sun size={17} strokeWidth={1.75} /> : <Moon size={17} strokeWidth={1.75} />}
        </button>
      </div>
    </header>
  );
}

function RightPanel() {
  const s = useStore();
  if (!s.rightPanel) return null;
  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-line bg-white shadow-soft dark:border-white/10 dark:bg-surface lg:static lg:w-[420px] lg:max-w-none">
      <div className="flex h-14 items-center gap-2 border-b border-line px-4 dark:border-white/10">
        <h2 className="font-semibold tracking-tight">
          {s.rightPanel.kind === 'artifact' ? s.rightPanel.title : 'PII Shield Inspector'}
        </h2>
        <button className="ml-auto rounded-lg p-1.5 text-sub hover:bg-canvas dark:hover:bg-elevated"
          aria-label="Close panel" onClick={() => s.setRightPanel(null)}>
          <X size={17} strokeWidth={1.75} />
        </button>
      </div>
      {s.rightPanel.kind === 'artifact' ? (
        <div className="min-h-0 flex-1">
          <ArtifactFrame html={s.rightPanel.html} title={s.rightPanel.title} />
          <p className="border-t border-line px-4 py-2 text-[11px] text-sub dark:border-white/10 dark:text-slate-500">
            Sandboxed iframe (allow-scripts only, no same-origin): this code cannot reach your keys, storage or cookies.
          </p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <p className="text-sm text-sub dark:text-slate-400">
            These values were masked on your device before sending and restored in the reply. The provider only saw the tokens.
          </p>
          <div className="mt-3 space-y-2">
            {s.lastPii.map((row) => (
              <div key={row.token} className="rounded-xl border border-line px-3 py-2 text-sm dark:border-white/10">
                <span className="font-mono text-emerald2">{row.token}</span>
                <span className="mx-2 text-sub">→</span>
                <span className="break-all">{row.original}</span>
              </div>
            ))}
            {s.lastPii.length === 0 && <p className="text-sm text-sub">Nothing masked in the last message.</p>}
          </div>
        </div>
      )}
    </aside>
  );
}

function MobileNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] dark:border-white/10 dark:bg-surface md:hidden">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end={to === '/'}
          className={({ isActive }) =>
            `flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[10px] ${isActive ? 'font-semibold text-cobalt' : 'text-sub dark:text-slate-400'}`}>
          <Icon size={19} strokeWidth={1.75} /> {label.replace(' Hub', '')}
        </NavLink>
      ))}
    </nav>
  );
}

function ProModal() {
  const s = useStore();
  if (!s.proOpen) return null;
  return (
    <Modal title="VaultMind Pro — €29 once, no subscription" onClose={() => s.setProOpen(false)}>
      <ul className="space-y-2 text-sm">
        {[
          'Unlimited custom skills and project folders',
          'Encrypted multi-device backup sync (your storage, your keys)',
          'Priority skill packs for European freelancers',
          'Lifetime updates — pay once, own it',
        ].map((line) => (
          <li key={line} className="flex gap-2">
            <ShieldCheck size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-emerald2" /> {line}
          </li>
        ))}
      </ul>
      <p className="mt-4 rounded-xl bg-canvas p-3 text-sm text-sub dark:bg-surface dark:text-slate-400">
        Checkout is not connected yet — this build is the free local-first workspace.
        Pro will be sold through Paddle when it launches; nothing is charged here.
      </p>
      <div className="mt-4 flex gap-2">
        <button className={btnPrimary} onClick={() => { s.setProOpen(false); s.toast('Noted — Pro checkout is not live yet.'); }}>
          Notify me at launch
        </button>
        <button className={btnGhost} onClick={() => s.setProOpen(false)}>Keep using free</button>
      </div>
    </Modal>
  );
}

function Shell() {
  const s = useStore();
  useEffect(() => { void s.load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex h-full">
      <Sidebar />
      {s.sidebarOpen && (
        <button aria-label="Close sidebar" className="fixed inset-0 z-30 bg-black/30 md:hidden"
          onClick={() => s.setSidebarOpen(false)} />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="min-h-0 flex-1 overflow-y-auto pb-16 md:pb-0">
          <Routes>
            <Route path="/" element={<ChatView />} />
            <Route path="/compare" element={<CompareView />} />
            <Route path="/skills" element={<SkillsHubView />} />
            <Route path="/plugins" element={<PluginsView />} />
            <Route path="/vault" element={<SettingsVaultView />} />
            <Route path="*" element={<ChatView />} />
          </Routes>
        </main>
      </div>
      <RightPanel />
      <MobileNav />
      <ProModal />
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}
