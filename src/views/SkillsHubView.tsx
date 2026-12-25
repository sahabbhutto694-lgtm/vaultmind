import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Blocks, Download, Plus, Trash2, ShieldAlert, Search } from 'lucide-react';
import { useStore, allSkills } from '../store/store';
import { Modal, btnPrimary, btnGhost, inputCls, labelCls } from '../components/ui';
import { SKILL_CATEGORIES, fetchGitHubSkill, type ImportedSkillDraft } from '../core/skills/skills';
import { uid } from '../types';

export default function SkillsHubView() {
  const s = useStore();
  const navigate = useNavigate();
  const [importUrl, setImportUrl] = useState('');
  const [draft, setDraft] = useState<ImportedSkillDraft | null>(null);
  const [importing, setImporting] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', category: 'Custom', description: '', instructions: '' });
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const all = allSkills(s);
  const q = query.trim().toLowerCase();
  const skills = all.filter((x) =>
    (catFilter === 'All' || x.category === catFilter) &&
    (!q || x.name.toLowerCase().includes(q) || x.description.toLowerCase().includes(q) || x.category.toLowerCase().includes(q)));
  const categories = [...SKILL_CATEGORIES, ...new Set(all.map((x) => x.category).filter((c) => !SKILL_CATEGORIES.includes(c)))];

  async function doImport() {
    setImporting(true);
    try {
      setDraft(await fetchGitHubSkill(importUrl));
    } catch (e) {
      s.toast(e instanceof Error ? e.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <Blocks size={20} strokeWidth={1.75} className="text-cobalt" /> Niche Skills Hub
          </h1>
          <p className="mt-1 text-sm text-sub dark:text-slate-400">
            {all.length} skills. One click turns a general model into a niche specialist. Skills are plain instructions, stored locally.
          </p>
        </div>
        <button className={`${btnPrimary} ml-auto`} onClick={() => setCreateOpen(true)}>
          <Plus size={15} strokeWidth={1.75} /> Create Custom Skill
        </button>
      </div>

      <div className="mt-5 rounded-2xl border border-line bg-white p-4 shadow-soft dark:border-white/10 dark:bg-elevated">
        <label className={labelCls}>Import GitHub SKILL.md URL</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={importUrl} onChange={(e) => setImportUrl(e.target.value)} className={inputCls}
            placeholder="https://github.com/owner/repo/blob/main/SKILL.md" />
          <button className={btnGhost} disabled={importing || !importUrl.trim()} onClick={() => void doImport()}>
            <Download size={15} strokeWidth={1.75} /> {importing ? 'Fetching…' : 'Fetch & Review'}
          </button>
        </div>
        <p className="mt-2 text-xs text-sub dark:text-slate-500">
          Only github.com / raw.githubusercontent.com, max 200KB, parsed as plain text — never executed.
          You review the exact instructions before anything is saved.
        </p>
      </div>

      <div className="relative mt-5">
        <Search size={15} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-sub" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search 25 skills…"
          className="w-full rounded-xl border border-line bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-cobalt dark:border-white/10 dark:bg-elevated" />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {['All', ...categories].map((cat) => (
          <button key={cat} onClick={() => setCatFilter(cat)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium ${catFilter === cat ? 'bg-cobalt text-white' : 'border border-line bg-white text-sub hover:bg-canvas dark:border-white/10 dark:bg-elevated dark:text-slate-400'}`}>
            {cat}
          </button>
        ))}
      </div>
      {skills.length === 0 && <p className="mt-6 text-sm text-sub dark:text-slate-400">No skills match your search.</p>}

      {categories.filter((cat) => skills.some((x) => x.category === cat)).map((cat) => (
        <section key={cat} className="mt-8">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-sub dark:text-slate-400">{cat}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {skills.filter((x) => x.category === cat).map((skill) => {
              const enabled = s.enabledSkillIds.includes(skill.id);
              const active = s.activeSkillId === skill.id;
              return (
                <div key={skill.id} className={`flex flex-col rounded-2xl border bg-white p-4 shadow-soft dark:bg-elevated ${active ? 'border-emerald2' : 'border-line dark:border-white/10'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-medium tracking-tight">{skill.name}</h3>
                    {!skill.builtIn && (
                      <button aria-label="Delete skill" className="text-sub hover:text-red-600"
                        onClick={() => { s.deleteCustomSkill(skill.id); s.toast('Skill deleted.'); }}>
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                  <p className="mt-1 flex-1 text-sm text-sub dark:text-slate-400">{skill.description}</p>
                  <div className="mt-4 flex gap-2">
                    <button
                      className={active ? btnPrimary : btnGhost}
                      onClick={() => { s.setActiveSkill(active ? null : skill.id); if (!active) navigate('/'); }}
                    >
                      {active ? 'Active in Chat' : 'Use in Chat'}
                    </button>
                    <button className={btnGhost} onClick={() => s.toggleSkill(skill.id)}>
                      {enabled ? 'Enabled' : 'Enable'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}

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
              s.toast('Skill saved locally.');
            }}>Save Skill</button>
            <button className={btnGhost} onClick={() => setDraft(null)}>Discard</button>
          </div>
        </Modal>
      )}

      {createOpen && (
        <Modal title="Create Custom Skill" wide onClose={() => setCreateOpen(false)}>
          <div className="space-y-3">
            <div><label className={labelCls}>Name</label>
              <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><label className={labelCls}>Category</label>
              <input className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
            <div><label className={labelCls}>Description</label>
              <input className={inputCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div><label className={labelCls}>System instructions</label>
              <textarea className={inputCls} rows={7} value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                placeholder="You are a specialist in… Always… Never…" /></div>
            <button className={btnPrimary} disabled={!form.name.trim() || !form.instructions.trim()} onClick={() => {
              s.addCustomSkill({ id: uid(), ...form, builtIn: false });
              setCreateOpen(false);
              setForm({ name: '', category: 'Custom', description: '', instructions: '' });
              s.toast('Custom skill saved locally.');
            }}>Save Skill</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
