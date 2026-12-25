// Built-in $0 browser plugins: document reader, GitHub repo reader, prompt optimizer.
import type { PluginKey } from '../../types';

export interface PluginInfo {
  key: PluginKey;
  name: string;
  category: string;
  desc: string;
  /** Installed out of the box; the rest show an Install button in the hub. */
  preinstalled: boolean;
}

export const PLUGIN_CATALOG: PluginInfo[] = [
  { key: 'piiShield', name: 'Auto PII Privacy Shield', category: 'Privacy', preinstalled: false,
    desc: 'Masks emails, IBANs, cards, phone numbers and your client names locally before sending, restores them in the reply.' },
  { key: 'docReader', name: 'Local Document Reader (PDF/CSV/MD)', category: 'Documents', preinstalled: false,
    desc: 'Attach .pdf, .csv, .md, .txt or .json in chat — parsed 100% in your browser, never uploaded.' },
  { key: 'artifacts', name: 'Live Artifacts Canvas', category: 'Canvas', preinstalled: false,
    desc: 'HTML/SVG from the model renders in a hardened sandbox that cannot reach your keys or storage.' },
  { key: 'githubReader', name: 'GitHub Public Repo Reader', category: 'Developer', preinstalled: false,
    desc: 'Pull a public repo README and file list into context for code questions.' },
  { key: 'promptOptimizer', name: 'Prompt Optimizer', category: 'Writing', preinstalled: false,
    desc: 'One click turns a rough prompt into structured instructions, locally.' },
  { key: 'mermaid', name: 'Mermaid Diagram Renderer', category: 'Canvas', preinstalled: false,
    desc: 'Mermaid code blocks in chat render as clean SVG flowcharts with 1-click SVG download, sanitized locally.' },
  { key: 'chatExport', name: 'Chat to PDF/Markdown Exporter', category: 'Documents', preinstalled: false,
    desc: 'Download the current conversation as clean Markdown or print-ready PDF from the chat header.' },
  { key: 'structuredOutput', name: 'JSON/CSV Data Extractor', category: 'Data', preinstalled: false,
    desc: 'Turn AI tables and lists into instant downloadable .csv or .json files, parsed on your device.' },
];

export const PREINSTALLED_PLUGINS: PluginKey[] =
  PLUGIN_CATALOG.filter((p) => p.preinstalled).map((p) => p.key);

export async function readDocumentLocally(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist');
    const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const data = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data }).promise;
    const pages: string[] = [];
    const maxPages = Math.min(pdf.numPages, 30);
    for (let i = 1; i <= maxPages; i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      pages.push(tc.items.map((it) => ('str' in it ? it.str : '')).join(' '));
    }
    return pages.join('\n\n').slice(0, 60_000);
  }
  if (/\.(csv|md|txt|json)$/.test(name)) {
    return (await file.text()).slice(0, 60_000);
  }
  throw new Error('Supported files: .pdf, .csv, .md, .txt, .json');
}

export interface RepoContext {
  repo: string;
  readme: string;
  files: string[];
}

export async function readGitHubRepo(url: string): Promise<RepoContext> {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new Error('That is not a valid URL.');
  }
  if (parsed.hostname !== 'github.com') throw new Error('Paste a public github.com repository URL.');
  const [owner, repo] = parsed.pathname.split('/').filter(Boolean);
  if (!owner || !repo) throw new Error('URL must look like github.com/owner/repo.');
  const cleanRepo = repo.replace(/\.git$/, '');

  const readmeRes = await fetch(`https://api.github.com/repos/${owner}/${cleanRepo}/readme`, {
    headers: { Accept: 'application/vnd.github.raw+json' },
  });
  const readme = readmeRes.ok ? (await readmeRes.text()).slice(0, 20_000) : '(no README found)';

  let files: string[] = [];
  const treeRes = await fetch(
    `https://api.github.com/repos/${owner}/${cleanRepo}/git/trees/HEAD?recursive=1`,
    { headers: { Accept: 'application/vnd.github+json' } },
  );
  if (treeRes.ok) {
    const json = (await treeRes.json()) as { tree?: { path: string; type: string }[] };
    files = (json.tree ?? []).filter((t) => t.type === 'blob').map((t) => t.path).slice(0, 200);
  }
  return { repo: `${owner}/${cleanRepo}`, readme, files };
}

export function optimizePrompt(raw: string): string {
  const text = raw.trim();
  if (!text) return raw;
  return [
    '## Task',
    text,
    '',
    '## Context',
    '- Audience and goal: (fill in who this is for and what success looks like)',
    '- Constraints: keep it practical, no invented facts or numbers.',
    '',
    '## Output format',
    '- Start with the direct answer, then supporting detail.',
    '- Use short headings and bullet points where they help.',
    '- End with one clear next step.',
    '',
    '## Quality bar',
    '- Be specific and concrete; flag anything you are unsure about instead of guessing.',
  ].join('\n');
}

// ---- Structured output extraction (tables / JSON / lists -> CSV & JSON) ----
export interface StructuredData { headers: string[]; rows: string[][] }

function splitTableRow(line: string): string[] {
  return line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim().replace(/\*\*/g, ''));
}

export function extractStructured(text: string): StructuredData | null {
  // JSON code block or bare JSON array/object
  const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/) || text.match(/(\[[\s\S]*\]|\{[\s\S]*\})/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1].trim()) as unknown;
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      if (arr.length && arr.every((x) => x && typeof x === 'object')) {
        const headers = [...new Set(arr.flatMap((x) => Object.keys(x as object)))];
        if (headers.length) {
          return { headers, rows: arr.map((x) => headers.map((h) => String((x as Record<string, unknown>)[h] ?? ''))) };
        }
      }
    } catch { /* not JSON, fall through */ }
  }
  // Markdown table
  const lines = text.split('\n');
  for (let i = 0; i + 1 < lines.length; i++) {
    if (lines[i].includes('|') && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      const headers = splitTableRow(lines[i]);
      const rows: string[][] = [];
      for (let j = i + 2; j < lines.length && lines[j].includes('|'); j++) rows.push(splitTableRow(lines[j]));
      if (headers.length && rows.length) return { headers, rows };
    }
  }
  // Bullet / numbered list -> single column
  const items = lines.map((l) => l.match(/^\s*(?:[-*+]|\d+[.)])\s+(.+)$/)?.[1]?.trim()).filter(Boolean) as string[];
  if (items.length >= 2) return { headers: ['item'], rows: items.map((x) => [x.replace(/\*\*/g, '')]) };
  return null;
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export function structuredToCsv(d: StructuredData): string {
  return [d.headers, ...d.rows].map((r) => r.map(csvCell).join(',')).join('\n');
}
export function structuredToJson(d: StructuredData): string {
  return JSON.stringify(d.rows.map((r) => Object.fromEntries(d.headers.map((h, i) => [h, r[i] ?? '']))), null, 2);
}

// ---- Chat export ----
export function chatToMarkdown(title: string, messages: { role: string; content: string; model?: string }[]): string {
  const lines = [`# ${title}`, '', `Exported from VaultMind on ${new Date().toISOString().slice(0, 10)}`, ''];
  for (const m of messages) {
    if (m.role === 'system') continue;
    lines.push(`## ${m.role === 'user' ? 'You' : `Assistant${m.model ? ` (${m.model})` : ''}`}`, '', m.content, '');
  }
  return lines.join('\n');
}

export function downloadText(filename: string, text: string, type = 'text/plain'): void {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
