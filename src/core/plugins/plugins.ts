// Built-in $0 browser plugins: document reader, GitHub repo reader, prompt optimizer.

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
