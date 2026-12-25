# VaultMind Security Model

VaultMind is a static single-page app with **no backend**. There is no
VaultMind server to send your data to; the only network calls are the ones
your browser makes directly to the AI provider you selected (or to GitHub
when you import a skill / read a public repo).

## API key vault

- Keys are stored only in your browser's IndexedDB.
- With a vault passphrase set, keys are encrypted at rest with
  **AES-256-GCM**, key derived via **PBKDF2 (250,000 iterations, random
  16-byte salt, random 12-byte IV)** using the native Web Crypto API.
- The passphrase itself is never stored; it lives in memory for the session.
  Locking the vault wipes keys from memory.
- Without a passphrase, keys are stored in plain form in IndexedDB — the UI
  warns about this. Set a passphrase on shared machines.
- Keys are never logged to the console, never sent to analytics, and never
  included in plain-text backups (only the encrypted blob, if a vault is set).

## Provider calls

Calls go only to official endpoints: `openrouter.ai`, `api.openai.com`,
`api.anthropic.com` (with the `anthropic-dangerous-direct-browser-access`
header Anthropic requires for browser calls),
`generativelanguage.googleapis.com`, or your own configured
OpenAI-compatible base URL (e.g. `http://localhost:11434/v1` for Ollama).

## XSS prevention

All AI responses, Markdown output and imported skill text are rendered
through `marked` + **DOMPurify** with script/style/iframe/form tags and
inline event handlers forbidden. `javascript:` links are stripped by
DOMPurify's default URI policy.

## Artifact sandbox

Live HTML/SVG artifacts render only inside:

```html
<iframe sandbox="allow-scripts" referrerpolicy="no-referrer" srcDoc="...">
```

`allow-same-origin` is **never** set, so artifact code runs in an opaque
origin and cannot access `localStorage`, IndexedDB, cookies, or your API keys.

## GitHub skill / repo importer

- Only `https://api.github.com/...` and `https://raw.githubusercontent.com/...`
  URLs are fetched (github.com blob links are converted to raw).
- Strict **200KB** size limit for skill files.
- Content is parsed strictly as plain text/Markdown — never `eval()`ed or
  executed.
- A **"Review Imported Skill Before Enabling"** modal shows the exact
  system instructions before anything is saved.

## PII Shield

When enabled, emails, IBANs, credit cards (Luhn-checked), phone numbers and
your custom client terms are masked into tokens (`[IBAN_1]`, `[CLIENT_1]`)
locally **before** the prompt is sent, and restored in the streamed reply.
The provider only ever sees the tokens. Masking is pattern-based — it is a
safety net, not a guarantee; review sensitive prompts before sending.

## Security headers

`vercel.json` (Vercel) and `public/_headers` (Cloudflare Pages) set
`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: no-referrer`,
`Permissions-Policy: camera=(), microphone=(), geolocation=()`, and a CSP
restricting `connect-src` to self plus the official AI/GitHub endpoints
(and localhost for Ollama). GitHub Pages does not support custom headers;
the app itself does not rely on them.
