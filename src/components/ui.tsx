import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import json from 'highlight.js/lib/languages/json';
import bash from 'highlight.js/lib/languages/bash';
import { X, Download } from 'lucide-react';
import { useStore } from '../store/store';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('css', css);
hljs.registerLanguage('json', json);
hljs.registerLanguage('bash', bash);

marked.setOptions({ breaks: true });

/** Mermaid diagram: lazy-loaded, strict security, SVG sanitized before insert. */
export function MermaidDiagram({ code }: { code: string }) {
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const mermaid = (await import('mermaid')).default;
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral' });
        const id = 'vm-mmd-' + Math.random().toString(36).slice(2, 10);
        const { svg: raw } = await mermaid.render(id, code);
        const clean = DOMPurify.sanitize(raw, { USE_PROFILES: { svg: true, svgFilters: true } });
        if (alive) setSvg(clean);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Diagram could not be rendered.');
      }
    })();
    return () => { alive = false; };
  }, [code]);
  if (error) return <pre className="overflow-x-auto rounded-xl bg-black/[.06] p-3 font-mono text-xs dark:bg-white/10">{code}\n\n({error})</pre>;
  if (!svg) return <p className="animate-pulse text-sm text-sub">Rendering diagram…</p>;
  return (
    <div className="my-3 rounded-2xl border border-line bg-white p-3 dark:border-white/10 dark:bg-surface">
      <div className="overflow-x-auto [&_svg]:mx-auto [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <button
        className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-cobalt hover:bg-canvas dark:hover:bg-elevated"
        onClick={() => {
          const blob = new Blob([svg], { type: 'image/svg+xml' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'vaultmind-diagram.svg';
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }}
      >
        <Download size={13} strokeWidth={1.75} /> Download SVG
      </button>
    </div>
  );
}

function MarkdownBlock({ text }: { text: string }) {
  const html = useMemo(() => {
    const raw = marked.parse(text, { async: false }) as string;
    const highlighted = raw.replace(
      /<code class="language-([\w-]+)">([\s\S]*?)<\/code>/g,
      (_m, lang: string, code: string) => {
        const decoded = code
          .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'").replace(/&amp;/g, '&');
        try {
          if (hljs.getLanguage(lang)) {
            return `<code class="hljs language-${lang}">${hljs.highlight(decoded, { language: lang }).value}</code>`;
          }
        } catch { /* fall through */ }
        return `<code>${code}</code>`;
      },
    );
    return DOMPurify.sanitize(highlighted, {
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
      FORBID_ATTR: ['onerror', 'onclick', 'onload', 'onmouseover'],
    });
  }, [text]);
  return <div className="vm-md" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Renders AI/markdown content only after DOMPurify sanitization; mermaid blocks become diagrams when the plugin is on. */
export function SafeMarkdown({ text }: { text: string }) {
  const mermaidOn = useStore((s) => s.plugins.mermaid);
  const parts = useMemo(() => text.split(/```mermaid\n([\s\S]*?)```/g), [text]);
  if (!mermaidOn || parts.length === 1) return <MarkdownBlock text={text} />;
  return (
    <div>
      {parts.map((part, i) =>
        i % 2 === 1
          ? <MermaidDiagram key={i} code={part.trim()} />
          : part.trim() ? <MarkdownBlock key={i} text={part} /> : null,
      )}
    </div>
  );
}

/** Hardened artifact sandbox: allow-scripts ONLY, never allow-same-origin. */
export function ArtifactFrame({ html, title }: { html: string; title: string }) {
  return (
    <iframe
      title={title}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      srcDoc={html}
      className="h-full w-full border-0 bg-white"
    />
  );
}

export function Modal({ title, onClose, children, wide }: {
  title: string; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onClose]);
  const node = (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}>
      <div
        className={`vm-modal max-h-[92vh] w-full overflow-y-auto rounded-2xl border border-line bg-white p-6 shadow-soft dark:border-white/10 dark:bg-elevated ${wide ? 'max-w-2xl' : 'max-w-md'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-sub hover:bg-canvas dark:hover:bg-surface">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed bottom-20 right-4 z-[60] flex flex-col gap-2 md:bottom-6">
      {toasts.map((t) => (
        <div key={t.id} className="vm-toast rounded-xl bg-ink px-4 py-2.5 text-sm text-white shadow-soft dark:bg-elevated dark:text-gray-100 dark:ring-1 dark:ring-white/10">
          {t.text}
        </div>
      ))}
    </div>
  );
}

export const inputCls =
  'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-cobalt dark:border-white/10 dark:bg-surface';
export const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-cobalt px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50';
export const btnGhost =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-medium hover:bg-canvas dark:border-white/10 dark:bg-surface dark:hover:bg-elevated';
export const labelCls = 'mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-sub dark:text-slate-400';

/** Accessible ON/OFF switch used across Models / Plugins / Settings. */
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch" aria-checked={on} aria-label={label}
      onClick={(e) => { e.stopPropagation(); onChange(!on); }}
      className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors ${on ? 'bg-emerald2' : 'bg-line dark:bg-white/15'}`}
    >
      <span className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
    </button>
  );
}

export function StatusDot({ on }: { on: boolean }) {
  return <span className={`h-2 w-2 shrink-0 rounded-full ${on ? 'bg-emerald2' : 'bg-slate-300 dark:bg-slate-600'}`} />;
}
