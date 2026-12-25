# VaultMind

A 100% local-first, GDPR-safe, Bring-Your-Own-Key (BYOK) AI workspace.
No VaultMind servers, no accounts, no uploads: chats, skills, folders and API
keys live in your browser (IndexedDB), and model calls go directly from your
browser to the provider you choose.

## Features

- **Multi-model BYOK chat (streaming)** — OpenRouter (including `:free` models),
  OpenAI, Anthropic Claude, Google Gemini, and any OpenAI-compatible endpoint
  (e.g. local Ollama). Live token + cost estimate under each reply.
- **Demo Mode** — simulated streaming, artifacts and PII demo with no key.
- **Side-by-side compare** — one prompt to 2–3 models at once.
- **Niche Skills Hub** — 15 built-in skills (Video & YouTube, Design, Coding,
  SEO & Marketing, Freelance & GDPR), custom skills, and a safe GitHub
  `SKILL.md` importer with a review-before-enable step.
- **5 browser plugins** — Auto PII Privacy Shield (2-way mask/restore),
  local document reader (PDF/CSV/MD/TXT/JSON), sandboxed Live Artifacts,
  GitHub public repo reader, prompt optimizer.
- **Workspace** — project folders with system instructions, saved prompt
  library, encrypted JSON backup export/import, Pro €29-once modal
  (checkout not connected in this build).

## Run locally

```bash
npm install
npm run dev
```

## Build & deploy

```bash
npm run build   # tsc --noEmit && vite build -> dist/
npm run preview
```

The build uses `base: './'` and hash routing, so the same `dist/` works on:

- **GitHub Pages** (project subpath, e.g. `username.github.io/vaultmind/`) —
  publish the contents of `dist/` to the `gh-pages` branch.
- **Vercel / Cloudflare Pages** — deploy the repo; `vercel.json` and
  `public/_headers` already carry the security headers.

## Security

See [SECURITY.md](./SECURITY.md) for the encryption, sanitization and
sandbox model.
