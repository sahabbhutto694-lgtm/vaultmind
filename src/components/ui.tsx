import { useEffect, useMemo, type ReactNode } from 'react';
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
import { X } from 'lucide-react';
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

/** Renders AI/markdown content only after DOMPurify sanitization. */
export function SafeMarkdown({ text }: { text: string }) {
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
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onClose}>
      <div
        className={`vm-modal max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-line bg-white p-6 shadow-soft dark:border-white/10 dark:bg-elevated ${wide ? 'max-w-2xl' : 'max-w-md'}`}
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
