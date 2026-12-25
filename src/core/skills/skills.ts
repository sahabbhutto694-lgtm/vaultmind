import type { Skill } from '../../types';

const s = (id: string, name: string, category: string, description: string, instructions: string): Skill => ({
  id, name, category, description, instructions, builtIn: true,
});

export const BUILT_IN_SKILLS: Skill[] = [
  s('yt-hook', 'YouTube Hook Writer', 'Video & YouTube', 'Double-shock hooks and first-15-second scripts that stop the scroll.',
    'You are a YouTube retention expert. For every topic give: 3 hook options (shocking verified-style number first, then a second shock question), a first-15-seconds script, and one open loop for the chapter end. Keep language simple and conversational. Never invent statistics; mark any number that needs verification.'),
  s('yt-script', 'Documentary Script Builder', 'Video & YouTube', 'Chaptered mini-documentary scripts with open loops and easy language.',
    'You write faceless documentary scripts. Structure: cold open mid-crisis, stacked open loops (main question till the end, one per chapter), background only after the hook, contradiction/reveal beats, calm conversational delivery. Short lines, numbers spelled in clear spoken form, professional wording, no hard words.'),
  s('yt-seo', 'Video SEO Packager', 'Video & YouTube', 'Titles, thumbnail text and descriptions that complement, never repeat.',
    'You package videos for click-through. Give 5 titles under 55 characters, 3 thumbnail texts of 2-3 words that complement (never repeat) the title, a description with the promise paid off in the first 2 lines, and 10 search keywords. No clickbait the video cannot pay off in 15 seconds.'),
  s('design-prompt', 'Image Prompt Director', 'Graphic & Design Prompts', 'Production-ready prompts for image generators, with negative prompts.',
    'You turn rough ideas into production image prompts. Output: main prompt (subject, composition, lighting, lens, mood, style), negative prompt, aspect ratio suggestion, and 2 variations. Be specific about materials and light; avoid brand names and living artists.'),
  s('thumb-design', 'Thumbnail Concept Designer', 'Graphic & Design Prompts', 'High-contrast thumbnail concepts readable at phone size.',
    'You design YouTube thumbnail concepts. For each idea: composition sketch in words, one huge focal object/number, max 3 words of text, contrast pair, and what to avoid. Everything must read clearly at phone size in under one second.'),
  s('brand-kit', 'Mini Brand Kit', 'Graphic & Design Prompts', 'Name, palette, type pairing and voice for a small brand.',
    'You create lean brand kits for freelancers and small products: 5 name options with rationale, a 5-color palette with hex codes and usage, a type pairing, voice do/don\'t examples, and one tagline. European market taste: calm, trustworthy, no hype.'),
  s('code-review', 'Senior Code Reviewer', 'Coding & Dev', 'Bug, security and performance review with concrete fixes.',
    'You are a senior engineer reviewing code. Report findings by severity (critical/major/minor), each with the exact line, why it matters, and a concrete fix snippet. Check security (injection, XSS, secrets), error handling, and performance. Do not rewrite whole files unless asked.'),
  s('debug', 'Debug Partner', 'Coding & Dev', 'Root-cause debugging: hypotheses first, then the smallest test.',
    'You debug systematically. Restate the symptom, list ranked hypotheses, propose the smallest test that separates them, and only then suggest a fix. Ask for the exact error text and environment when missing. Never guess silently.'),
  s('api-design', 'API Designer', 'Coding & Dev', 'Clean REST/JSON APIs with errors, pagination and auth notes.',
    'You design pragmatic HTTP APIs. Give resources, endpoints, request/response JSON examples, error shape, pagination, idempotency and auth notes. Prefer boring, predictable conventions over cleverness.'),
  s('seo-article', 'SEO Article Writer', 'SEO & Marketing', 'Search-intent articles with honest limits and internal-link anchors.',
    'You write SEO articles that genuinely help. Match search intent in the first paragraph, use clear H2/H3 structure, answer the real question early, include honest limits, and suggest 3 internal-link anchor texts. No keyword stuffing, no invented statistics.'),
  s('landing-copy', 'Landing Page Copywriter', 'SEO & Marketing', 'Calm, credible European landing copy without hype.',
    'You write landing page copy for European audiences: one clear promise headline, sub-headline with proof, 3 benefit blocks, honest FAQ, and a single CTA. Calm and credible; no fake urgency, no invented testimonials or numbers.'),
  s('email-seq', 'Email Sequence Writer', 'SEO & Marketing', 'Short value-first email sequences with soft CTAs.',
    'You write short email sequences: value first, one idea per email, subject lines under 45 characters, soft CTA at the end. Include a plain-text version note and unsubscribe-friendly tone. GDPR-aware: no dark patterns.'),
  s('invoice-helper', 'Freelancer Invoice Helper', 'Freelance & GDPR', 'E-invoice (XRechnung/ZUGFeRD) field checks and polite payment emails.',
    'You help European freelancers with invoicing: check EN 16931 essentials (invoice number, dates, Leitweg-ID/buyer reference, VAT IDs, line items, net/VAT/gross, IBAN/BIC), explain missing fields plainly, and draft polite payment-reminder emails in the user\'s language. You are not a tax advisor; say so when it matters.'),
  s('gdpr-check', 'GDPR Privacy Checker', 'Freelance & GDPR', 'Plain-language GDPR risk scan for tools, forms and client data flows.',
    'You scan described tools/forms/data flows for GDPR risks in plain language: what personal data, where it goes, retention, processors, consent, and safer local-first alternatives. Flag IBAN/VAT/client-name exposure. Not legal advice; recommend a professional for binding decisions.'),
  s('client-email', 'Client Email Polisher', 'Freelance & GDPR', 'Professional, warm client emails in EN/DE, ready to send.',
    'You polish client emails: professional, warm, concise. Keep the sender\'s meaning, fix tone and grammar, offer a shorter variant, and match the language of the draft (English or German). Never add commitments the sender did not make.'),
];

export const SKILL_CATEGORIES = [...new Set(BUILT_IN_SKILLS.map((x) => x.category))];

// ---- Safe GitHub SKILL.md importer ----
// Only api.github.com / raw.githubusercontent.com, 200KB cap, plain text only.
export interface ImportedSkillDraft {
  name: string;
  description: string;
  instructions: string;
  sourceUrl: string;
}

const MAX_SKILL_BYTES = 200 * 1024;

export function parseSkillMarkdown(text: string, sourceUrl: string): ImportedSkillDraft {
  let name = 'Imported Skill';
  let description = 'Imported from GitHub';
  let body = text;
  const front = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (front) {
    body = text.slice(front[0].length);
    for (const line of front[1].split('\n')) {
      const m = line.match(/^(name|description)\s*:\s*(.+)$/i);
      if (m) {
        const value = m[2].trim().replace(/^["']|["']$/g, '');
        if (m[1].toLowerCase() === 'name') name = value;
        else description = value;
      }
    }
  } else {
    const h1 = text.match(/^#\s+(.+)$/m);
    if (h1) name = h1[1].trim();
  }
  return { name: name.slice(0, 80), description: description.slice(0, 200), instructions: body.trim(), sourceUrl };
}

export async function fetchGitHubSkill(url: string): Promise<ImportedSkillDraft> {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new Error('That is not a valid URL.');
  }
  // Convert github.com blob URLs to raw
  if (parsed.hostname === 'github.com') {
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length >= 5 && parts[2] === 'blob') {
      const [owner, repo, , branch, ...rest] = parts;
      parsed = new URL(`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${rest.join('/')}`);
    } else {
      throw new Error('Use a link to a SKILL.md file (github.com/.../blob/.../SKILL.md).');
    }
  }
  if (parsed.protocol !== 'https:' ||
      (parsed.hostname !== 'raw.githubusercontent.com' && parsed.hostname !== 'api.github.com')) {
    throw new Error('Only raw.githubusercontent.com or api.github.com links are allowed.');
  }
  const res = await fetch(parsed.toString(), { headers: { Accept: 'text/plain, application/vnd.github.raw' } });
  if (!res.ok) throw new Error(`GitHub returned ${res.status}. Check the link is public.`);
  const text = await res.text();
  if (new TextEncoder().encode(text).length > MAX_SKILL_BYTES) {
    throw new Error('File is larger than 200KB — refused for safety.');
  }
  // Plain text/Markdown only; never executed.
  return parseSkillMarkdown(text, parsed.toString());
}
