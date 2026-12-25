import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Braces, Check, ChevronDown, Compass, Layers, Library, Lightbulb, Pencil,
  Play, Plus, Search, Slash, Star, Tags, Trash2, X,
} from 'lucide-react';
import { useStore } from '../store/store';
import { btnGhost, btnPrimary, inputCls, labelCls } from '../components/ui';
import { STARTER_PROMPTS, type StarterPrompt } from '../core/prompts/starter';
import type { SavedPrompt } from '../types';

const cardCls =
  'flex flex-col rounded-2xl border border-line bg-white p-4 shadow-soft dark:border-white/10 dark:bg-elevated';
const btnDark =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-ink dark:hover:bg-slate-200';
const btnSmall =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium hover:bg-canvas dark:border-white/10 dark:bg-surface dark:hover:bg-elevated';
const btnSmallPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-cobalt px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700';

const VARIABLE_RE = /(\{\{[^{}]+\}\})/g;

/** Unique {{variables}} in a prompt body, in order of first appearance. */
function variablesOf(body: string): string[] {
  return [...new Set(body.match(/\{\{[^{}]+\}\}/g) ?? [])];
}

/** Prompt text with {{variables}} highlighted. Caller controls truncation. */
function HighlightedText({ text, className = '' }: { text: string; className?: string }) {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return (
    <p className={className}>
      {oneLine.split(VARIABLE_RE).map((part, i) =>
        /^\{\{[^{}]+\}\}$/.test(part) ? (
          <span
            key={i}
            className="rounded bg-amber-100 px-1 py-px font-mono text-[0.92em] font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
          >
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </p>
  );
}

function TagChips({ tags }: { tags?: string[] }) {
  if (!tags?.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <span
          key={tag}
          className="rounded-full bg-canvas px-2 py-0.5 text-[11px] font-medium text-sub dark:bg-surface dark:text-slate-400"
        >
          {tag}
        </span>
      ))}
    </div>
  );
}

interface EditorForm {
  title: string;
  description: string;
  body: string;
  tags: string[];
  favorite: boolean;
}

const emptyForm: EditorForm = { title: '', description: '', body: '', tags: [], favorite: false };

export default function PromptsView() {
  const s = useStore();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [browseOpen, setBrowseOpen] = useState(false);
  const [browseQuery, setBrowseQuery] = useState('');
  const [browseTag, setBrowseTag] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Editor: null = library view, otherwise add (id null) or edit (id set).
  const [editor, setEditor] = useState<{ id: string | null } | null>(null);
  const [form, setForm] = useState<EditorForm>(emptyForm);
  const [tagInput, setTagInput] = useState('');
  const [openTip, setOpenTip] = useState<'variables' | 'slash' | null>('variables');

  const savedTags = useMemo(
    () => [...new Set(s.prompts.flatMap((p) => p.tags ?? []))].sort((a, b) => a.localeCompare(b)),
    [s.prompts],
  );
  const starterTags = useMemo(
    () => [...new Set(STARTER_PROMPTS.flatMap((p) => p.tags))].sort((a, b) => a.localeCompare(b)),
    [],
  );
  // A starter counts as added when a saved prompt has the same title.
  const addedTitles = useMemo(
    () => new Set(s.prompts.map((p) => p.title.trim().toLowerCase())),
    [s.prompts],
  );

  useEffect(() => {
    if (tagFilter && !savedTags.includes(tagFilter)) setTagFilter('');
  }, [tagFilter, savedTags]);

  useEffect(() => {
    if (!browseOpen) return;
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') setBrowseOpen(false); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [browseOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return s.prompts
      .filter((p) => !favoritesOnly || p.favorite)
      .filter((p) => !tagFilter || (p.tags ?? []).includes(tagFilter))
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          (p.description ?? '').toLowerCase().includes(q) ||
          p.body.toLowerCase().includes(q) ||
          (p.tags ?? []).some((t) => t.toLowerCase().includes(q)),
      )
      .sort((a, b) =>
        Number(b.favorite ?? false) - Number(a.favorite ?? false) ||
        a.title.localeCompare(b.title),
      );
  }, [s.prompts, query, tagFilter, favoritesOnly]);

  const browseFiltered = useMemo(() => {
    const q = browseQuery.trim().toLowerCase();
    return STARTER_PROMPTS
      .filter((p) => !browseTag || p.tags.includes(browseTag))
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.body.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)),
      );
  }, [browseQuery, browseTag]);

  // ---- Actions -------------------------------------------------------------
  function openAdd() {
    setForm(emptyForm);
    setTagInput('');
    setOpenTip('variables');
    setEditor({ id: null });
  }

  function openEdit(p: SavedPrompt) {
    setForm({
      title: p.title,
      description: p.description ?? '',
      body: p.body,
      tags: [...(p.tags ?? [])],
      favorite: Boolean(p.favorite),
    });
    setTagInput('');
    setOpenTip('variables');
    setEditor({ id: p.id });
  }

  function addTag(raw: string) {
    const tags = raw.split(',').map((t) => t.trim()).filter(Boolean);
    if (!tags.length) return;
    setForm((f) => {
      const next = [...f.tags];
      for (const tag of tags) {
        if (!next.some((t) => t.toLowerCase() === tag.toLowerCase())) next.push(tag);
      }
      return { ...f, tags: next };
    });
    setTagInput('');
  }

  function saveEditor() {
    if (!editor) return;
    const title = form.title.trim();
    const body = form.body.trim();
    if (!title || !body) {
      s.toast('Title and Prompt are required.');
      return;
    }
    // Include a tag that was typed but not yet confirmed with Enter.
    const pending = tagInput.trim();
    const tags = pending && !form.tags.some((t) => t.toLowerCase() === pending.toLowerCase())
      ? [...form.tags, pending]
      : form.tags;
    const extra = {
      description: form.description.trim() || undefined,
      tags,
      favorite: form.favorite,
    };
    if (editor.id) {
      s.updatePrompt(editor.id, { title, body, ...extra });
      s.toast('Prompt updated.');
    } else {
      s.addPrompt(title, body, extra);
      s.toast('Prompt added to your library.');
    }
    setEditor(null);
  }

  function usePrompt(p: SavedPrompt) {
    try {
      localStorage.setItem('vaultmind-prompt-draft', p.body);
    } catch { /* ChatView simply will not pick a draft up */ }
    const vars = variablesOf(p.body);
    s.toast(
      vars.length
        ? `Prompt loaded in Chat — replace the highlighted ${vars.join(', ')} before sending.`
        : 'Prompt loaded in Chat.',
    );
    navigate('/');
  }

  function addStarter(p: StarterPrompt) {
    s.addPrompt(p.title, p.body, { description: p.description, tags: [...p.tags] });
    s.toast(`"${p.title}" added to your library.`);
  }

  // ---- Editor --------------------------------------------------------------
  if (editor) {
    const vars = variablesOf(form.body);
    const suggestedTags = savedTags
      .filter((t) => !form.tags.some((x) => x.toLowerCase() === t.toLowerCase()))
      .slice(0, 8);
    const tips: { key: 'variables' | 'slash'; icon: typeof Braces; title: string; body: ReactNode }[] = [
      {
        key: 'variables',
        icon: Braces,
        title: 'Template Variables',
        body: (
          <>
            Put placeholders like{' '}
            <span className="rounded bg-amber-100 px-1 font-mono text-xs text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">{'{{topic}}'}</span>{' '}
            and{' '}
            <span className="rounded bg-amber-100 px-1 font-mono text-xs text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">{'{{audience}}'}</span>{' '}
            anywhere in your prompt. When you use the prompt in Chat, the variables stay highlighted
            in the message box so you can replace each one before sending — one saved prompt, endless
            variations.
          </>
        ),
      },
      {
        key: 'slash',
        icon: Slash,
        title: 'Slash Command / in Chat',
        body: (
          <>
            In Chat, type <span className="rounded bg-canvas px-1.5 py-0.5 font-mono text-xs dark:bg-surface">/</span>{' '}
            in the message box to search your saved prompts by title or tag and insert one without
            leaving the conversation. Then fill in its {'{{variables}}'} and send.
          </>
        ),
      },
    ];

    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="min-w-0 truncate text-xl font-semibold tracking-tight">{editor.id ? (form.title.trim() || 'My Prompt') : 'My Prompt'}</h1>
          <button
            type="button"
            aria-label={form.favorite ? 'Remove from favorites' : 'Mark as favorite'}
            aria-pressed={form.favorite}
            onClick={() => setForm((f) => ({ ...f, favorite: !f.favorite }))}
            className={`rounded-lg p-1.5 hover:bg-canvas dark:hover:bg-elevated ${
              form.favorite ? 'text-amber-500' : 'text-sub dark:text-slate-400'
            }`}
          >
            <Star size={19} strokeWidth={1.75} fill={form.favorite ? 'currentColor' : 'none'} />
          </button>
          <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
            {editor.id ? 'Editing' : 'Draft'}
          </span>
          <div className="ml-auto flex flex-wrap gap-2">
            <button className={btnPrimary} onClick={saveEditor}>
              {editor.id ? 'Save changes' : <><Plus size={15} strokeWidth={1.75} /> Add prompt</>}
            </button>
            <button className={btnGhost} onClick={() => setEditor(null)}>Cancel</button>
          </div>
        </div>

        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1fr_320px]">
          {/* Left: prompt fields */}
          <section className="rounded-2xl border border-line bg-white p-5 shadow-soft dark:border-white/10 dark:bg-elevated">
            <div>
              <label htmlFor="prompt-title" className={labelCls}>
                Title <span className="text-red-500">*</span>
              </label>
              <input
                id="prompt-title"
                autoFocus
                className={inputCls}
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Prompt Title (e.g., 'Cold Outreach Email')"
              />
            </div>
            <div className="mt-4">
              <label htmlFor="prompt-description" className={labelCls}>Description</label>
              <input
                id="prompt-description"
                className={inputCls}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="What is this prompt for? (optional)"
              />
            </div>
            <div className="mt-4">
              <label htmlFor="prompt-body" className={labelCls}>
                Prompt <span className="text-red-500">*</span>
              </label>
              <textarea
                id="prompt-body"
                className={`${inputCls} min-h-[320px] resize-y font-mono text-[13px] leading-relaxed`}
                value={form.body}
                onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                placeholder={'Write your prompt here…\n\nExample: Write a {{tone}} email to {{recipient}} about {{topic}}.'}
              />
              <p className="mt-2 text-xs text-sub dark:text-slate-500">
                {'Use {{field 1}} {{field 2}}... as placeholders — they stay highlighted in Chat so you can fill them in before sending.'}
              </p>
              {vars.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-sub dark:text-slate-400">Variables:</span>
                  {vars.map((v) => (
                    <span
                      key={v}
                      className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                    >
                      {v}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Right: tags + tips */}
          <div className="space-y-5">
            <section className="rounded-2xl border border-line bg-white p-5 shadow-soft dark:border-white/10 dark:bg-elevated">
              <label htmlFor="prompt-tags" className={labelCls}>Tags</label>
              <input
                id="prompt-tags"
                className={inputCls}
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTag(tagInput);
                  } else if (e.key === 'Backspace' && !tagInput && form.tags.length) {
                    setForm((f) => ({ ...f, tags: f.tags.slice(0, -1) }));
                  }
                }}
                onBlur={() => { if (tagInput.trim()) addTag(tagInput); }}
                placeholder="Type a tag and press Enter"
              />
              <p className="mt-2 text-xs text-sub dark:text-slate-500">
                Press Enter to add a new tag. Tags make prompts easy to filter and find with / in Chat.
              </p>
              {form.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {form.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full bg-cobalt/10 py-1 pl-2.5 pr-1.5 text-xs font-medium text-cobalt dark:bg-cobalt/20"
                    >
                      {tag}
                      <button
                        type="button"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => setForm((f) => ({ ...f, tags: f.tags.filter((t) => t !== tag) }))}
                        className="rounded-full p-0.5 hover:bg-cobalt/20"
                      >
                        <X size={12} strokeWidth={2} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {suggestedTags.length > 0 && (
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-sub dark:text-slate-400">
                    Your tags
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {suggestedTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => addTag(tag)}
                        className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs text-sub hover:border-cobalt hover:text-cobalt dark:border-white/10 dark:text-slate-400"
                      >
                        <Plus size={12} strokeWidth={2} /> {tag}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-line bg-white p-5 shadow-soft dark:border-white/10 dark:bg-elevated">
              <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
                <Lightbulb size={16} strokeWidth={1.75} className="text-amber-500" /> Tips
              </h2>
              <div className="mt-3 divide-y divide-line dark:divide-white/10">
                {tips.map(({ key, icon: Icon, title, body }) => {
                  const open = openTip === key;
                  return (
                    <div key={key}>
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpenTip(open ? null : key)}
                        className="flex w-full items-center gap-2 py-3 text-left text-sm font-medium"
                      >
                        <Icon size={15} strokeWidth={1.75} className="shrink-0 text-cobalt" />
                        <span className="flex-1">{title}</span>
                        <ChevronDown
                          size={15}
                          strokeWidth={1.75}
                          className={`shrink-0 text-sub transition-transform dark:text-slate-400 ${open ? 'rotate-180' : ''}`}
                        />
                      </button>
                      {open && (
                        <p className="pb-3 text-sm leading-relaxed text-sub dark:text-slate-400">{body}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  // ---- Library (empty + saved) ---------------------------------------------
  const badges = [
    {
      icon: Layers,
      title: 'Reusable Prompts',
      text: 'Save a prompt once and drop it into any chat in one click.',
    },
    {
      icon: Braces,
      title: 'Variables Support',
      text: 'Add {{field}} placeholders and fill them in before sending.',
    },
    {
      icon: Tags,
      title: 'Organize with Tags',
      text: 'Group prompts by project, client or topic and filter fast.',
    },
    {
      icon: Star,
      title: 'Quick Favorites',
      text: 'Star your best prompts to keep them one filter away.',
    },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight">Prompt Library</h1>
          <p className="mt-1 text-sm text-sub dark:text-slate-400">
            Save reusable prompts with {'{{variables}}'}, organize them with tags, and use them in
            Chat in one click. Stored only on this device.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={btnPrimary} onClick={openAdd}>
            <Plus size={15} strokeWidth={1.75} /> Add prompt
          </button>
          <button className={btnDark} onClick={() => setBrowseOpen(true)}>
            <Compass size={15} strokeWidth={1.75} /> Browse prompts
          </button>
        </div>
      </div>

      {s.prompts.length === 0 ? (
        <>
          <section className="mx-auto mt-12 max-w-2xl rounded-3xl border border-line bg-white px-6 py-12 text-center shadow-soft dark:border-white/10 dark:bg-elevated">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cobalt/10 text-cobalt">
              <Library size={26} strokeWidth={1.75} />
            </span>
            <h2 className="mt-4 text-lg font-semibold tracking-tight">No prompts yet</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-sub dark:text-slate-400">
              Create your first reusable prompt, or start from a ready-made template in the
              starter library.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <button className={btnPrimary} onClick={openAdd}>
                <Plus size={15} strokeWidth={1.75} /> Create new prompt
              </button>
              <button className={btnDark} onClick={() => setBrowseOpen(true)}>
                <Compass size={15} strokeWidth={1.75} /> Browse prompts
              </button>
            </div>
          </section>

          <div className="mx-auto mt-6 grid max-w-3xl gap-3 sm:grid-cols-2">
            {badges.map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="flex gap-3 rounded-2xl border border-line bg-white p-4 shadow-soft dark:border-white/10 dark:bg-elevated"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cobalt/10 text-cobalt">
                  <Icon size={17} strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-medium tracking-tight">{title}</h3>
                  <p className="mt-0.5 text-sm text-sub dark:text-slate-400">
                    {title === 'Variables Support' ? (
                      <>
                        Add{' '}
                        <span className="rounded bg-amber-100 px-1 font-mono text-xs font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                          {'{{field}}'}
                        </span>{' '}
                        placeholders and fill them in before sending.
                      </>
                    ) : (
                      text
                    )}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search size={15} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-sub" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search prompts…"
                aria-label="Search prompts"
                className="w-full rounded-xl border border-line bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-cobalt dark:border-white/10 dark:bg-elevated"
              />
            </div>
            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              aria-label="Filter by tags"
              className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-cobalt dark:border-white/10 dark:bg-elevated md:w-48"
            >
              <option value="">Filter by tags</option>
              {savedTags.map((tag) => (
                <option key={tag} value={tag}>{tag}</option>
              ))}
            </select>
            <button
              type="button"
              aria-pressed={favoritesOnly}
              onClick={() => setFavoritesOnly((v) => !v)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-medium ${
                favoritesOnly
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                  : 'border border-line bg-white text-sub hover:bg-canvas dark:border-white/10 dark:bg-elevated dark:text-slate-400 dark:hover:bg-surface'
              }`}
            >
              <Star size={15} strokeWidth={1.75} fill={favoritesOnly ? 'currentColor' : 'none'} />
              Favorites
            </button>
          </div>
          <p className="mt-3 text-xs text-sub dark:text-slate-500">
            {filtered.length} of {s.prompts.length} {s.prompts.length === 1 ? 'prompt' : 'prompts'}
            {favoritesOnly ? ' · favorites only' : ''}
            {tagFilter ? ` · tag "${tagFilter}"` : ''}
          </p>

          {filtered.length === 0 ? (
            <section className="mt-4 rounded-2xl border border-line bg-white px-6 py-10 text-center shadow-soft dark:border-white/10 dark:bg-elevated">
              <h2 className="font-medium tracking-tight">No prompts match your filters</h2>
              <p className="mt-1 text-sm text-sub dark:text-slate-400">
                Try a different search, tag, or turn the favorites filter off.
              </p>
              <button
                className={`${btnGhost} mt-4`}
                onClick={() => { setQuery(''); setTagFilter(''); setFavoritesOnly(false); }}
              >
                Clear filters
              </button>
            </section>
          ) : (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {filtered.map((p) => (
                <article key={p.id} className={cardCls}>
                  <div className="flex items-start gap-2">
                    <h2 className="min-w-0 flex-1 font-medium tracking-tight">{p.title}</h2>
                    <button
                      type="button"
                      aria-label={p.favorite ? `Remove "${p.title}" from favorites` : `Mark "${p.title}" as favorite`}
                      aria-pressed={Boolean(p.favorite)}
                      onClick={() => s.updatePrompt(p.id, { favorite: !p.favorite })}
                      className={`shrink-0 rounded-lg p-1.5 hover:bg-canvas dark:hover:bg-surface ${
                        p.favorite ? 'text-amber-500' : 'text-sub dark:text-slate-500'
                      }`}
                    >
                      <Star size={17} strokeWidth={1.75} fill={p.favorite ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  {p.description && (
                    <p className="mt-1 line-clamp-2 text-sm text-sub dark:text-slate-400">{p.description}</p>
                  )}
                  <div className="mt-2.5 rounded-xl bg-canvas px-3 py-2 dark:bg-surface">
                    <HighlightedText
                      text={p.body}
                      className="line-clamp-2 text-[13px] leading-relaxed text-sub dark:text-slate-400"
                    />
                  </div>
                  {(p.tags?.length ?? 0) > 0 && (
                    <div className="mt-3">
                      <TagChips tags={p.tags} />
                    </div>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                    {deletingId === p.id ? (
                      <>
                        <span className="text-xs font-medium text-red-600 dark:text-red-400">
                          Delete this prompt?
                        </span>
                        <button
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                          onClick={() => {
                            s.deletePrompt(p.id);
                            setDeletingId(null);
                            s.toast('Prompt deleted.');
                          }}
                        >
                          <Trash2 size={13} strokeWidth={1.75} /> Confirm delete
                        </button>
                        <button className={btnSmall} onClick={() => setDeletingId(null)}>Cancel</button>
                      </>
                    ) : (
                      <>
                        <button className={btnSmallPrimary} onClick={() => usePrompt(p)}>
                          <Play size={13} strokeWidth={1.75} /> Use
                        </button>
                        <button className={btnSmall} onClick={() => openEdit(p)}>
                          <Pencil size={13} strokeWidth={1.75} /> Edit
                        </button>
                        <button
                          className="ml-auto inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                          onClick={() => setDeletingId(p.id)}
                        >
                          <Trash2 size={13} strokeWidth={1.75} /> Delete
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* Browse starter prompts */}
      {browseOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setBrowseOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Browse prompts"
            className="vm-modal flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-line bg-white p-6 shadow-soft dark:border-white/10 dark:bg-elevated"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold tracking-tight">Browse prompts</h2>
                <p className="mt-0.5 text-sm text-sub dark:text-slate-400">
                  {STARTER_PROMPTS.length} ready-made templates. Click + to add one to your library,
                  then fill in its {'{{variables}}'} in Chat.
                </p>
              </div>
              <button
                onClick={() => setBrowseOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-sub hover:bg-canvas dark:hover:bg-surface"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search size={15} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-sub" />
                <input
                  autoFocus
                  value={browseQuery}
                  onChange={(e) => setBrowseQuery(e.target.value)}
                  placeholder="Search starter prompts…"
                  aria-label="Search starter prompts"
                  className="w-full rounded-xl border border-line bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-cobalt dark:border-white/10 dark:bg-surface"
                />
              </div>
              <select
                value={browseTag}
                onChange={(e) => setBrowseTag(e.target.value)}
                aria-label="Filter by tags"
                className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-cobalt dark:border-white/10 dark:bg-surface sm:w-48"
              >
                <option value="">Filter by tags</option>
                {starterTags.map((tag) => (
                  <option key={tag} value={tag}>{tag}</option>
                ))}
              </select>
            </div>

            <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
              {browseFiltered.length === 0 ? (
                <p className="py-8 text-center text-sm text-sub dark:text-slate-400">
                  No starter prompts match your search.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {browseFiltered.map((p) => {
                    const added = addedTitles.has(p.title.trim().toLowerCase());
                    return (
                      <article key={p.title} className={cardCls}>
                        <h3 className="font-medium tracking-tight">{p.title}</h3>
                        <HighlightedText
                          text={p.body}
                          className="mt-1.5 truncate text-sm text-sub dark:text-slate-400"
                        />
                        <div className="mt-auto flex items-end gap-2 pt-4">
                          <div className="min-w-0 flex-1">
                            <TagChips tags={p.tags} />
                          </div>
                          <button
                            type="button"
                            disabled={added}
                            aria-label={added ? `"${p.title}" already added` : `Add "${p.title}" to your library`}
                            title={added ? 'Already in your library' : 'Add to your library'}
                            onClick={() => addStarter(p)}
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-white transition-colors ${
                              added
                                ? 'cursor-default bg-emerald2/15 text-emerald2'
                                : 'bg-emerald2 hover:bg-emerald-700'
                            }`}
                          >
                            {added
                              ? <Check size={17} strokeWidth={2.25} />
                              : <Plus size={17} strokeWidth={2.25} />}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
