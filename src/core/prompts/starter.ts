/**
 * Starter prompt library shown in Prompts → Browse prompts.
 *
 * Each entry is a ready-to-save template: the user adds it to their own
 * library (title match = already added), then fills the {{variables}}
 * in Chat before sending. Keep titles unique — PromptsView uses them
 * to detect which starters are already saved.
 */
export interface StarterPrompt {
  title: string;
  description: string;
  body: string;
  tags: string[];
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  // ---- Coding -------------------------------------------------------------
  {
    title: 'Debug This Code',
    description: 'Find the root cause of a bug and get a minimal, tested fix.',
    tags: ['coding', 'debugging'],
    body: `You are a senior {{language}} developer. Debug the code below.

Code:
{{paste your code}}

Error / unexpected behaviour:
{{error message or what happens}}

Expected behaviour:
{{what should happen instead}}

Answer in this order:
1. Root cause in 2-3 sentences (point to the exact line).
2. The smallest fix that solves it — show only the changed lines, not the whole file.
3. Why the fix works.
4. One quick test or check I can run to confirm it.
Do not invent APIs or library functions. If information is missing, ask for it instead of guessing.`,
  },
  {
    title: 'Explain Code Simply',
    description: 'Understand unfamiliar code line by line, in plain language.',
    tags: ['coding', 'learning'],
    body: `Explain the following {{language}} code to a {{experience level, e.g. junior developer}}.

Code:
{{paste your code}}

Structure your answer:
1. One-sentence summary: what does this code do overall?
2. Walkthrough of the important parts in order, in plain language.
3. Inputs, outputs and side effects.
4. Anything risky, confusing or easy to break, and why.
5. A tiny example of how it is used.
Avoid jargon; when a technical term is unavoidable, define it in one short phrase.`,
  },
  {
    title: 'Write Unit Tests',
    description: 'Generate focused unit tests, including edge cases, for a function.',
    tags: ['coding', 'testing'],
    body: `Write unit tests for the following {{language}} code using {{test framework, e.g. Vitest}}.

Code under test:
{{paste your code}}

Cover:
1. The happy path with realistic data.
2. Edge cases: empty, null/undefined, boundary values, very large input.
3. Error cases: invalid input should fail in the documented way.
Rules: one behaviour per test, descriptive test names ("returns X when Y"), no mocking unless truly needed (explain why if you mock), and flag any behaviour in the code that looks like a bug instead of writing a test that locks it in.`,
  },
  {
    title: 'Refactor for Readability',
    description: 'Clean up working code without changing what it does.',
    tags: ['coding', 'refactoring'],
    body: `Refactor this {{language}} code for readability. Behaviour must stay exactly the same.

Code:
{{paste your code}}

Constraints: {{constraints, e.g. no new dependencies, keep the public API unchanged}}

Deliver:
1. The refactored code.
2. A short list of what you changed and why (naming, structure, duplication removed).
3. Anything you deliberately did NOT change, and the risk if I change it later.
Prefer clear names over clever one-liners. If a part is already fine, leave it alone.`,
  },

  // ---- Marketing ----------------------------------------------------------
  {
    title: 'Cold Outreach Email',
    description: 'A short, personal cold email that earns a reply, not a delete.',
    tags: ['marketing', 'email', 'outreach'],
    body: `Write a cold outreach email.

I sell: {{your product or service}}
To: {{target role and company type, e.g. owners of dental clinics in Germany}}
Their likely pain: {{the problem they have}}
Proof I can offer: {{result, client or number — leave blank if none}}
Call to action: {{e.g. a 15-minute call this week}}

Rules: under 90 words, one personalised opening line (use a {{placeholder}} for the personal detail), one clear benefit, no hype or fake urgency, no "I hope this email finds you well". Give me 3 subject-line options and 2 versions of the email: direct and friendly.`,
  },
  {
    title: 'Landing Page Copy',
    description: 'Headline, subheadline, benefits and CTA for a product page.',
    tags: ['marketing', 'copywriting'],
    body: `Write landing page copy for {{product name}}.

What it does: {{one-sentence description}}
Target customer: {{who it is for}}
Main outcome they want: {{the result, in their words}}
Key differentiator: {{why this instead of alternatives}}
Price / offer: {{price or free trial details}}

Produce: 5 headline options (max 8 words each), 1 subheadline, 3 benefit blocks (heading + 2 sentences, benefit first, feature second), a short "how it works" in 3 steps, answers to the 3 most likely objections, and 3 CTA button texts. Keep claims honest — flag anything that would need proof before publishing.`,
  },
  {
    title: '7-Day Social Content Calendar',
    description: 'A week of post ideas with hooks, formats and CTAs for one niche.',
    tags: ['marketing', 'social-media'],
    body: `Create a 7-day social media content calendar.

Platform: {{platform, e.g. LinkedIn / Instagram / X}}
Niche and audience: {{niche and who follows you}}
Goal this week: {{e.g. leads, followers, product sales}}
Tone: {{tone, e.g. practical and friendly}}

For each day give: the topic, the hook (first line, written out), the format (text post, carousel, short video…), a 3-5 line outline, and the call to action. Mix educational, story and offer posts — no two days the same type. End with the 3 strongest hooks ranked, and why.`,
  },

  // ---- SEO ----------------------------------------------------------------
  {
    title: 'SEO Blog Outline',
    description: 'A search-intent-first outline with headings, FAQs and internal links.',
    tags: ['seo', 'blogging'],
    body: `Create an SEO blog outline.

Main keyword: {{main keyword}}
Search intent: {{informational / commercial / transactional}}
Target reader: {{who they are and what they already know}}
Word count target: {{e.g. 1500}}

Deliver: 3 title options (keyword early, under 60 characters), an H2/H3 outline where each heading answers one sub-question, what to cover under each heading in 1-2 lines, 4 FAQ questions with one-line answer angles, 3 internal-link suggestions with anchor text, and one original angle competitors usually miss. Do not stuff keywords — write for the reader first.`,
  },
  {
    title: 'Meta Title & Description',
    description: 'Click-worthy meta tags within length limits, with variants to test.',
    tags: ['seo', 'meta'],
    body: `Write meta title and meta description options for this page.

Page topic: {{what the page is about}}
Main keyword: {{main keyword}}
Audience and intent: {{who searches this and why}}
Unique selling point: {{what makes this page better than the top results}}

Give 5 title options (50-60 characters, keyword near the front, no clickbait) and 5 description options (140-155 characters, one benefit + a soft call to action). Show the character count next to each. Then recommend the strongest pair and explain why in one sentence.`,
  },
  {
    title: 'Keyword Cluster & Search Intent',
    description: 'Group keywords into clusters and map each to one page type.',
    tags: ['seo', 'keywords'],
    body: `Organise these keywords into topical clusters.

Keywords:
{{paste your keyword list}}

Business / site type: {{e.g. local clinic, SaaS tool, blog}}
Country and language: {{market}}

For each cluster give: cluster name, the main keyword, supporting keywords, search intent (informational / commercial / transactional / navigational), the one page type that should target it (blog post, landing page, comparison, FAQ…), and priority (high / medium / low) with a one-line reason. Flag keywords that overlap and would cannibalise each other. One cluster = one page.`,
  },

  // ---- YouTube scripts ----------------------------------------------------
  {
    title: 'YouTube Hook & Script Outline',
    description: 'A retention-first outline: double hook, chapters, open loops, CTA.',
    tags: ['youtube', 'script'],
    body: `Write a YouTube script outline.

Topic: {{video topic}}
Audience: {{who watches and what they care about}}
Video length: {{e.g. 7 minutes}}
Verified facts / sources I must use: {{paste facts — do not invent numbers}}
Tone and language: {{e.g. simple conversational English}}

Structure: 1) Hook for the first 15 seconds — a shocking verified number or question first, then a second open loop. 2) Chapters with a one-line promise each and an open-loop question at the end of every chapter. 3) The payoff/reveal near the end, not given away early. 4) A natural subscribe CTA tied to the next video. Keep sentences short and spoken, not written. Flag any claim that still needs a source.`,
  },
  {
    title: 'YouTube Title & Thumbnail Ideas',
    description: 'Title/thumbnail pairs that complement instead of repeating each other.',
    tags: ['youtube', 'titles', 'thumbnails'],
    body: `Generate YouTube title and thumbnail concepts.

Video topic: {{what the video is about}}
Most shocking verified fact: {{the number or moment viewers will not believe}}
Audience: {{target viewers}}

Give 8 title options (under 50 characters where possible, curiosity without clickbait, the promise must be paid off in the first 15 seconds). For the best 3 titles, give a thumbnail concept: max 3 words of text, the main visual, and the emotion. The thumbnail text must complement the title, never repeat it. Rank the 3 pairs by click potential and say why.`,
  },
  {
    title: 'Shorts Script (60 Seconds)',
    description: 'A vertical short script with the shock in the very first frame.',
    tags: ['youtube', 'shorts', 'script'],
    body: `Write a YouTube Shorts script (max 60 seconds, about 130-150 spoken words).

Topic: {{topic}}
Shocking verified fact or number: {{the hook fact}}
Language and tone: {{e.g. fast, simple Hindi / English}}

Rules: the first spoken line IS the hook — the shocking number or question, no intro, no "welcome back". One idea only. Short punchy lines, a new beat every 3-5 seconds, an open loop in the middle, and the payoff in the last 5 seconds with a reason to watch the full video or subscribe. Also give: the first-frame on-screen text (max 3 words, huge) and a title under 40 characters.`,
  },

  // ---- GDPR & freelance ---------------------------------------------------
  {
    title: 'GDPR Privacy Notice Draft',
    description: 'A structured privacy-notice draft for a small site or app (not legal advice).',
    tags: ['gdpr', 'privacy', 'legal'],
    body: `Draft a GDPR privacy notice for {{website or app name}}.

What the service does: {{one sentence}}
Personal data collected: {{e.g. email, name, IP address, analytics}}
Why it is collected: {{purposes}}
Tools / processors used: {{e.g. hosting, email provider, analytics — with countries}}
Contact for privacy requests: {{email}}

Write it in plain {{language, e.g. English / German}} with sections: controller, data we collect, legal bases (Art. 6 GDPR), processors and international transfers, retention, user rights (access, deletion, portability, objection), cookies, and how to complain to a supervisory authority. Mark every place where I must confirm a fact with [CONFIRM]. This is a draft, not legal advice — list at the end what a lawyer or DPO should check before publishing.`,
  },
  {
    title: 'Freelance Proposal',
    description: 'A client-ready proposal with scope, timeline, price and boundaries.',
    tags: ['freelance', 'proposal'],
    body: `Write a freelance project proposal.

Client and project: {{client type and what they need}}
Deliverables: {{what you will deliver}}
Out of scope: {{what is explicitly not included}}
Timeline: {{start and delivery estimate}}
Price: {{amount, currency, net or gross / VAT treatment}}
Payment terms: {{e.g. 50% upfront, rest on delivery}}

Structure: short intro showing I understood their goal, deliverables, out of scope, timeline with milestones, price and payment terms, revision rounds included, and one easy next step to accept. Warm and professional, no overpromising. Keep my numbers exactly as given. End with a 3-line version I can paste into a chat message.`,
  },
  {
    title: 'Scope-Creep Reply',
    description: 'A polite, firm reply when a client asks for extra work for free.',
    tags: ['freelance', 'client', 'email'],
    body: `Write a reply to a client asking for extra work outside the agreed scope.

Original agreed scope: {{what was agreed}}
New request: {{what they now want added}}
Relationship: {{new client / long-term client}}
My price and time for the extra work: {{extra cost and delay, if known}}
Language: {{English / German}}

Tone: warm, appreciative, firm — no apologising for the boundary. Acknowledge the idea, remind them what the current scope covers, present the extra as a simple add-on with price/time impact, and give them an easy yes/no choice. Give two versions: short (chat) and formal (email).`,
  },

  // ---- Writing ------------------------------------------------------------
  {
    title: 'Rewrite in a Clearer Tone',
    description: 'Make any text simpler and more professional without losing meaning.',
    tags: ['writing', 'editing'],
    body: `Rewrite the text below.

Text:
{{paste your text}}

Target tone: {{e.g. professional and friendly}}
Audience: {{who will read it}}
Length: {{shorter / same / slightly longer}}

Rules: keep every fact, number and name exactly as written; use short sentences and everyday words; remove filler and repetition; do not add claims that are not in the original. Deliver the rewrite first, then a brief list of the main changes you made and why.`,
  },
  {
    title: 'Summarize & Extract Action Items',
    description: 'Turn meeting notes or a long text into decisions, owners and deadlines.',
    tags: ['writing', 'summary', 'meetings'],
    body: `Summarise the following {{meeting notes / article / email thread}}.

Content:
{{paste the text}}

Output:
1. Summary in max 5 bullet points.
2. Decisions made (only what was actually agreed, not just discussed).
3. Action table: task, owner (named person or UNASSIGNED), deadline (exact date if stated, otherwise TBD — never invent one).
4. Open questions and risks.
If something is ambiguous, quote the original line next to it instead of guessing.`,
  },
  {
    title: 'Professional Email Reply',
    description: 'A polished reply to a tricky email, in your voice and language.',
    tags: ['writing', 'email'],
    body: `Draft a reply to this email.

Email I received:
{{paste the email}}

What I want to achieve: {{e.g. accept but push the deadline, decline politely, ask for payment}}
Key points I must include: {{facts, dates, numbers}}
Tone: {{e.g. firm but friendly}}
Language: {{English / German}}

Give one ready-to-send version (subject line included if it is a new thread), under 150 words, with one clear next step at the end. Then a shorter alternative if the situation allows it. Do not invent commitments I did not mention.`,
  },
  {
    title: 'Translate & Localize',
    description: 'Translate text so it sounds native, not machine-translated.',
    tags: ['writing', 'translation'],
    body: `Translate the text below from {{source language}} to {{target language}}.

Text:
{{paste your text}}

Audience and context: {{e.g. website visitors in Germany, formal business email}}
Tone: {{formal / informal / marketing}}

Rules: translate meaning, not word-for-word; adapt idioms, date/number formats and units to the target locale; keep brand names, product names and {{variables}} unchanged; flag any phrase that has no clean equivalent and give 2 options. Deliver the translation only, then a short list of localisation choices you made.`,
  },
];
