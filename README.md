# VaultMind

A 100% local-first, GDPR-safe, Bring-Your-Own-Key (BYOK) AI workspace.
No VaultMind servers, no accounts, no uploads: chats, skills, folders and API
keys live in your browser (IndexedDB), and model calls go directly from your
browser to the provider you choose.

## Features

- **Multi-model BYOK chat (streaming)** — OpenRouter (including `:free` models),
  OpenAI, Anthropic Claude, Google Gemini, DeepSeek, Mistral, Groq, and any
  OpenAI-compatible endpoint (e.g. local Ollama). Live token + cost estimate.
- **Models workspace (`#/models`)** — master-detail catalogue with provider
  list, search + `:free` filter, per-model inspector (context, pricing,
  capabilities, temperature/top-P/max-token sliders), live OpenRouter model
  fetching, custom model IDs, API Keys and Global Settings sub-tabs.
- **Demo Mode** — simulated streaming, artifacts and PII demo with no key.
- **Side-by-side compare** — one prompt to 2–3 models at once.
- **Plugins Hub (`#/plugins`)** — one store + installed sidebar for
  **Plugins** (8 built-in: PII Shield, document reader, sandboxed Artifacts,
  GitHub repo reader, prompt optimizer, Mermaid diagrams, chat export,
  JSON/CSV extractor; 5 pre-installed), **MCPs** (curated + custom remote
  HTTP/SSE or localhost endpoints with connection probe and safety warnings),
  and **Skills** (25 niche skills, custom skills, safe GitHub `SKILL.md`
  importer with review-before-enable). Clear Install vs Installed ✓ states.
- **Settings (`#/settings`)** — grouped Account & Data (storage, encrypted
  backup, delete-all), Connections & API Vault, Share Workspace, Pro,
  Preferences (currency, appearance, density, PII), Shortcuts, MCP manager
  and Internal Prompts.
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
