import type { ProviderId } from '../../types';

export interface ModelInfo {
  id: string;
  label: string;
  free?: boolean;
  /** rough USD per 1M tokens (input+output blended) for estimate only */
  pricePer1M?: number;
  contextLength?: number;
  description?: string;
  vision?: boolean;
  tools?: boolean;
  reasoning?: boolean;
  isNew?: boolean;
}

export interface ProviderInfo {
  label: string;
  keyHint: string;
  /** OpenAI-compatible base URL, when the provider speaks that dialect. */
  baseUrl?: string;
  models: ModelInfo[];
}

export const PROVIDER_ORDER: ProviderId[] = [
  'openrouter', 'openai', 'anthropic', 'gemini', 'deepseek', 'mistral', 'groq', 'custom',
];

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  openrouter: {
    label: 'OpenRouter',
    keyHint: 'sk-or-… (free :free models available)',
    baseUrl: 'https://openrouter.ai/api/v1',
    models: [
      { id: 'openrouter/free', label: 'Free Models Router', free: true, pricePer1M: 0, contextLength: 128000, vision: true, tools: true, description: 'OpenRouter routes to an available free model automatically — best default to avoid rate limits.' },
      { id: 'deepseek/deepseek-chat-v3-0324:free', label: 'DeepSeek V3 (free)', free: true, pricePer1M: 0, contextLength: 128000, tools: true, description: 'Strong open-weight general model, free tier on OpenRouter.' },
      { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (free)', free: true, pricePer1M: 0, contextLength: 131000, tools: true, description: 'Meta open-weight instruct model, free tier.' },
      { id: 'google/gemini-2.0-flash-exp:free', label: 'Gemini 2.0 Flash (free)', free: true, pricePer1M: 0, contextLength: 1000000, vision: true, tools: true, description: 'Fast multimodal Gemini with a 1M context window.' },
      { id: 'qwen/qwen3-235b-a22b:free', label: 'Qwen3 235B (free)', free: true, pricePer1M: 0, contextLength: 131000, reasoning: true, isNew: true, description: 'Large Qwen3 mixture-of-experts with reasoning.' },
      { id: 'openai/gpt-4o-mini', label: 'GPT-4o mini', pricePer1M: 0.4, contextLength: 128000, vision: true, tools: true, description: 'Small, fast, multimodal OpenAI model via OpenRouter.' },
      { id: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4', pricePer1M: 9, contextLength: 200000, vision: true, tools: true, reasoning: true, description: 'Anthropic flagship for coding and long documents.' },
      { id: 'google/gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', pricePer1M: 0.6, contextLength: 1000000, vision: true, tools: true, reasoning: true, isNew: true, description: 'Latest fast Gemini Flash-Lite with 1M context.' },
    ],
  },
  openai: {
    label: 'OpenAI',
    keyHint: 'sk-…',
    baseUrl: 'https://api.openai.com/v1',
    models: [
      { id: 'gpt-4o-mini', label: 'GPT-4o mini', pricePer1M: 0.4, contextLength: 128000, vision: true, tools: true, description: 'Everyday fast multimodal model.' },
      { id: 'gpt-4o', label: 'GPT-4o', pricePer1M: 6, contextLength: 128000, vision: true, tools: true, description: 'Flagship multimodal model.' },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', pricePer1M: 0.8, contextLength: 1000000, vision: true, tools: true, isNew: true, description: 'Long-context coding and instruction following.' },
    ],
  },
  anthropic: {
    label: 'Anthropic',
    keyHint: 'sk-ant-…',
    models: [
      { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', pricePer1M: 9, contextLength: 200000, vision: true, tools: true, reasoning: true, description: 'Best balance of speed and depth for coding and writing.' },
      { id: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku', pricePer1M: 2.4, contextLength: 200000, vision: true, tools: true, description: 'Fast, economical Claude for high-volume work.' },
    ],
  },
  gemini: {
    label: 'Google Gemini',
    keyHint: 'AIza…',
    models: [
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', pricePer1M: 0.6, contextLength: 1000000, vision: true, tools: true, reasoning: true, isNew: true, description: 'Latest fast Gemini Flash-Lite with 1M context. Connecting a key auto-loads the live model list.' },
    ],
  },
  deepseek: {
    label: 'DeepSeek',
    keyHint: 'sk-… (platform.deepseek.com)',
    baseUrl: 'https://api.deepseek.com/v1',
    models: [
      { id: 'deepseek-chat', label: 'DeepSeek Chat (V3)', pricePer1M: 0.4, contextLength: 128000, tools: true, description: 'DeepSeek general chat model, very low cost.' },
      { id: 'deepseek-reasoner', label: 'DeepSeek Reasoner (R1)', pricePer1M: 1.2, contextLength: 128000, reasoning: true, description: 'Chain-of-thought reasoning model.' },
    ],
  },
  mistral: {
    label: 'Mistral',
    keyHint: '… (console.mistral.ai)',
    baseUrl: 'https://api.mistral.ai/v1',
    models: [
      { id: 'mistral-small-latest', label: 'Mistral Small', pricePer1M: 0.3, contextLength: 128000, tools: true, description: 'European small model, fast and economical.' },
      { id: 'mistral-large-latest', label: 'Mistral Large', pricePer1M: 4, contextLength: 128000, tools: true, description: 'Mistral flagship for complex multilingual work.' },
      { id: 'codestral-latest', label: 'Codestral', pricePer1M: 0.6, contextLength: 256000, tools: true, description: 'Code-specialised Mistral model.' },
    ],
  },
  groq: {
    label: 'Groq',
    keyHint: 'gsk_…',
    baseUrl: 'https://api.groq.com/openai/v1',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B (Groq)', pricePer1M: 0.7, contextLength: 131000, tools: true, description: 'Open-weight Llama at Groq inference speed.' },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant', pricePer1M: 0.1, contextLength: 131000, tools: true, description: 'Near-instant small model for quick tasks.' },
    ],
  },
  custom: {
    label: 'Custom / Ollama',
    keyHint: 'optional for local Ollama',
    models: [
      { id: 'llama3.1', label: 'llama3.1 (Ollama)', free: true, pricePer1M: 0, contextLength: 128000, description: 'Runs on your own machine via Ollama.' },
      { id: 'mistral', label: 'mistral (Ollama)', free: true, pricePer1M: 0, contextLength: 32000, description: 'Local Mistral via Ollama.' },
      { id: 'qwen2.5', label: 'qwen2.5 (Ollama)', free: true, pricePer1M: 0, contextLength: 128000, description: 'Local Qwen via Ollama.' },
    ],
  },
};

export const API_KEY_AS_MODEL_MESSAGE =
  'That looks like an API key — paste it in the API Key box, not Custom Model ID.';

/** True when a "model ID" is really an API key/token pasted in the wrong box. */
export function looksLikeApiKey(id: string): boolean {
  const v = id.trim();
  if (!v) return false;
  return v.startsWith('sk-') || v.startsWith('AIza') || v.startsWith('AQ.')
    || v.startsWith('gsk_') || /\s/.test(v) || v.length > 80;
}

export function isValidModelId(id: string): boolean {
  const v = id.trim();
  return v.length > 0 && !looksLikeApiKey(v);
}

/** Clean default model per provider (first catalogue entry). */
export function cleanDefaultModel(provider: ProviderId): string {
  return PROVIDERS[provider].models[0]?.id ?? '';
}

/** Reset an invalid / key-like stored model ID to the provider default. */
export function sanitizeModelId(provider: ProviderId, model: string): string {
  return isValidModelId(model) ? model.trim() : cleanDefaultModel(provider);
}

export const GEMINI_KEY_WARNING =
  'Google Gemini requires a free AI Studio API key starting with AIza... (get one at aistudio.google.com/apikey).';

/** Warning when a non-AIza token (e.g. an AQ. Google Cloud token) is pasted as a Gemini key. */
export function geminiKeyWarning(key: string): string | null {
  const v = key.trim();
  return v && !v.startsWith('AIza') ? GEMINI_KEY_WARNING : null;
}

/** Native Gemini generateContent URL: strips models/ prefix, trims + encodes key. */
export function geminiGenerateContentUrl(model: string, apiKey: string): string {
  const cleanModelId = model.trim().replace(/^models\//, '');
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModelId)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
}

export function formatContext(n?: number): string {
  if (!n) return '—';
  if (n >= 1000000) return `${Math.round(n / 1000000)}M`;
  return `${Math.round(n / 1000)}K`;
}

export type MessagePart =
  | { type: 'text'; text: string }
  | { type: 'image'; mime: string; data: string }
  | { type: 'file'; mime: string; data: string; name: string };

export interface StreamMessage {
  role: 'user' | 'assistant';
  content: string;
  parts?: MessagePart[];
}

/** Conversation history for an LLM: error bubbles and system rows excluded. */
export function toHistory(
  messages: { role: string; content: string; isError?: boolean }[],
): StreamMessage[] {
  return messages
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && !m.isError
      && !m.content.startsWith('**Error:**') && m.content.trim().length > 0)
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));
}

export interface StreamRequest {
  provider: ProviderId;
  model: string;
  apiKey: string;
  customBaseUrl: string;
  system: string;
  messages: StreamMessage[];
  onToken: (text: string) => void;
  signal?: AbortSignal;
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  /** Chat only: on OpenRouter :free 429, retry once via openrouter/free. */
  autoFallbackFreeRouter?: boolean;
  /** Chat only: on Gemini 404/429, refresh live models + retry once. */
  autoFallbackGemini?: boolean;
  onAutoFallback?: (note: string, model?: string) => void;
}

export const FREE_ROUTER_MODEL = 'openrouter/free';
export const AUTO_FALLBACK_NOTE = 'Auto-switched to Free Models Router due to provider rate limit.';

export class ProviderHttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export function shouldAutoFallback(provider: ProviderId, model: string, status: number): boolean {
  return provider === 'openrouter' && status === 429 && model.endsWith(':free') && model !== FREE_ROUTER_MODEL;
}

/** Gemini dead-end statuses worth one seamless retry on another model. */
export function shouldGeminiAutoRetry(status: number): boolean {
  return status === 404 || status === 429;
}

/** Next active Gemini flash-lite/flash model, never the failed one. */
export function nextGeminiModel(models: ModelInfo[], current: string): ModelInfo | null {
  const pool = models.filter((m) => m.id !== current);
  return pool.find((m) => /flash-lite/i.test(m.id) && !/preview|exp/i.test(m.id))
    ?? pool.find((m) => /flash/i.test(m.id) && !/preview|exp/i.test(m.id))
    ?? pool.find((m) => /flash/i.test(m.id))
    ?? null;
}

/** Plain-English inline error for the connect modal (key never echoed). */
export function connectErrorMessage(provider: ProviderId, status: number): string {
  const name = PROVIDERS[provider].label;
  if (status === 401 || status === 403) {
    return `That ${name} key was rejected. Check you pasted the whole key, or get a new one with the link below.`;
  }
  if (status === 429) return `${name} is rate-limiting right now. Wait a moment and try again.`;
  if (status === 0) return `Could not reach ${name} to verify the key. Check your connection and try again.`;
  return `${name} could not verify that key (error ${status}). Check the key and try again.`;
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function isFreeModel(provider: ProviderId, model: string): boolean {
  if (model === FREE_ROUTER_MODEL || model.endsWith(':free')) return true;
  const info = PROVIDERS[provider].models.find((m) => m.id === model);
  return Boolean(info?.free) || info?.pricePer1M === 0;
}

export function estimateCostEur(provider: ProviderId, model: string, tokens: number): number {
  if (isFreeModel(provider, model)) return 0;
  const info = PROVIDERS[provider].models.find((m) => m.id === model);
  const usd = ((info?.pricePer1M ?? 1) * tokens) / 1_000_000;
  return usd * 0.92;
}

/** Footer cost label; free models read e.g. `$0.0000 (free)`. */
export function formatCost(costEur: number, currency: 'EUR' | 'USD' | 'GBP'): string {
  const symbol = currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
  if (!costEur) return `${symbol}0.0000 (free)`;
  const value = currency === 'EUR' ? costEur : currency === 'GBP' ? costEur * 0.85 : costEur / 0.92;
  return `~${symbol}${value.toFixed(4)} est.`;
}

/** Headers for OpenRouter chat completions (attribution + auth). */
export function openRouterHeaders(apiKey: string, origin?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'HTTP-Referer': origin ?? (typeof window !== 'undefined' ? window.location.origin : ''),
    'X-Title': 'VaultMind',
  };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  return headers;
}

/** Turn a provider HTTP error body into a short readable message + hint. */
export function formatProviderError(status: number, body: string): string {
  let detail = '';
  try {
    const j = JSON.parse(body) as { error?: { message?: string } | string; message?: string };
    detail = (typeof j.error === 'string' ? j.error : j.error?.message) || j.message || '';
  } catch { detail = body.trim(); }
  detail = detail.replace(/\s+/g, ' ').slice(0, 240);
  const label = status === 429 ? 'Rate limit (429)'
    : status === 401 || status === 403 ? `Invalid or missing API key (${status})`
    : `Provider error ${status}`;
  const hint = status === 429 || status === 401 || status === 403
    ? '\n\nTry another `:free` model or check your key in Models → API Keys.'
    : '';
  return `${label}${detail ? `: ${detail}` : ''}${hint}`;
}

async function readSse(res: Response, extract: (json: unknown) => string, onToken: (t: string) => void) {
  if (!res.ok || !res.body) {
    const body = await res.text().catch(() => '');
    throw new ProviderHttpError(res.status, formatProviderError(res.status, body));
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const text = extract(JSON.parse(data));
        if (text) onToken(text);
      } catch {
        /* ignore keep-alive / partial lines */
      }
    }
  }
}

const openAiDelta = (j: unknown): string => {
  const o = j as { choices?: { delta?: { content?: string } }[] };
  return o.choices?.[0]?.delta?.content ?? '';
};

function partsOf(m: StreamMessage): MessagePart[] {
  return m.parts?.length ? m.parts : [{ type: 'text', text: m.content }];
}

/** OpenAI-compatible content: text + image_url parts; other files become a note. */
export function toOpenAiContent(m: StreamMessage): string | unknown[] {
  const parts = partsOf(m);
  if (parts.length === 1 && parts[0].type === 'text') return parts[0].text;
  return parts.map((part) => {
    if (part.type === 'text') return { type: 'text', text: part.text };
    if (part.type === 'image') {
      return { type: 'image_url', image_url: { url: `data:${part.mime};base64,${part.data}` } };
    }
    return { type: 'text', text: `[Attached file "${part.name}" (${part.mime}) — this provider cannot read it directly.]` };
  });
}

/** Anthropic content blocks: text + base64 image source blocks. */
export function toAnthropicContent(m: StreamMessage): string | unknown[] {
  const parts = partsOf(m);
  if (parts.length === 1 && parts[0].type === 'text') return parts[0].text;
  return parts.map((part) => {
    if (part.type === 'text') return { type: 'text', text: part.text };
    if (part.type === 'image') {
      return { type: 'image', source: { type: 'base64', media_type: part.mime, data: part.data } };
    }
    return { type: 'text', text: `[Attached file "${part.name}" (${part.mime}) — this provider cannot read it directly.]` };
  });
}

/** Gemini parts: text + inlineData (images, PDF, audio, video). */
export function toGeminiParts(m: StreamMessage): unknown[] {
  return partsOf(m).map((part) => {
    if (part.type === 'text') return { text: part.text };
    return { inlineData: { mimeType: part.mime, data: part.data } };
  });
}

export async function streamChat(req: StreamRequest): Promise<void> {
  const { provider, model, apiKey, system, messages, onToken, signal } = req;

  if (provider !== 'anthropic' && provider !== 'gemini') {
    const all = [
      ...(system ? [{ role: 'system', content: system }] : []),
      ...messages.map((m) => ({ role: m.role, content: toOpenAiContent(m) })),
    ];
    const base = provider === 'custom'
      ? (req.customBaseUrl || 'http://localhost:11434/v1').replace(/\/$/, '')
      : (PROVIDERS[provider].baseUrl ?? 'https://openrouter.ai/api/v1');
    const headers: Record<string, string> = provider === 'openrouter'
      ? openRouterHeaders(apiKey)
      : { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) };
    const attempt = async (attemptModel: string, emit: (t: string) => void) => {
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: attemptModel, messages: all, stream: true, temperature: req.temperature, top_p: req.topP, max_tokens: req.maxTokens }),
        signal,
      });
      await readSse(res, openAiDelta, emit);
    };
    let emitted = false;
    try {
      await attempt(model, (t) => { emitted = true; onToken(t); });
    } catch (e) {
      const status = e instanceof ProviderHttpError ? e.status : 0;
      if (!req.autoFallbackFreeRouter || emitted || !shouldAutoFallback(provider, model, status)) throw e;
      req.onAutoFallback?.(AUTO_FALLBACK_NOTE);
      await attempt(FREE_ROUTER_MODEL, onToken);
    }
    return;
  }

  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model, max_tokens: req.maxTokens ?? 4096, temperature: req.temperature, top_p: req.topP, system,
        messages: messages.map((m) => ({ role: m.role, content: toAnthropicContent(m) })),
        stream: true,
      }),
      signal,
    });
    await readSse(
      res,
      (j) => {
        const o = j as { type?: string; delta?: { text?: string } };
        return o.type === 'content_block_delta' ? (o.delta?.text ?? '') : '';
      },
      onToken,
    );
    return;
  }

  // Google Gemini, native API directly from the browser (no VaultMind
  // server in between). generateContent with the key in the query string,
  // models/ prefix stripped; text + image/PDF/audio/video inlineData parts.
  const geminiAttempt = async (attemptModel: string) => {
    const res = await fetch(geminiGenerateContentUrl(attemptModel, apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: system ? { parts: [{ text: system }] } : undefined,
        generationConfig: { temperature: req.temperature, topP: req.topP, maxOutputTokens: req.maxTokens },
        contents: messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: toGeminiParts(m),
        })),
      }),
      signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new ProviderHttpError(res.status, formatProviderError(res.status, body));
    }
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      promptFeedback?: { blockReason?: string };
    };
    const text = json.candidates?.[0]?.content?.parts?.map((x) => x.text ?? '').join('') ?? '';
    if (text) onToken(text);
    else if (json.promptFeedback?.blockReason) {
      throw new Error(`Gemini blocked this prompt (${json.promptFeedback.blockReason}). Try rephrasing.`);
    }
  };
  try {
    await geminiAttempt(model);
  } catch (e) {
    const status = e instanceof ProviderHttpError ? e.status : 0;
    if (!req.autoFallbackGemini || !shouldGeminiAutoRetry(status)) throw e;
    // Retired (404) or rate-limited (429): refresh the live list, pick the
    // next active flash-lite/flash model and retry once, seamlessly.
    let next: ModelInfo | null = null;
    try {
      next = nextGeminiModel(await fetchLiveModelsForProvider('gemini', apiKey), model);
    } catch { /* refresh failed — surface the original error below */ }
    if (!next) throw e;
    req.onAutoFallback?.(`Auto-switched to ${next.id}`, next.id);
    await geminiAttempt(next.id);
  }
}
// ---- Demo mode: realistic simulated streaming, zero network ----
export async function streamDemo(
  prompt: string,
  system: string,
  onToken: (t: string) => void,
): Promise<void> {
  const wantsArtifact = /html|landing|page|artifact|svg|chart|dashboard/i.test(prompt);
  const skillLine = system ? `\n\n> Demo mode is applying your active skill instructions locally.\n` : '';
  const body = wantsArtifact
    ? `Here is a small live artifact you can preview in the right-hand canvas. It runs in a hardened sandbox, so it can never touch your keys or storage.\n\n\`\`\`html\n<!doctype html><html><head><style>body{font-family:system-ui;background:#0B0D12;color:#F3F4F6;display:grid;place-items:center;height:100vh;margin:0}.card{background:#181D2A;border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:28px;text-align:center}h1{color:#2563EB;margin:0 0 8px}button{background:#059669;color:#fff;border:0;border-radius:8px;padding:10px 18px;cursor:pointer}</style></head><body><div class="card"><h1>VaultMind Artifact</h1><p>Sandboxed. Local. Yours.</p><button onclick="this.textContent='Clicked safely'">Try me</button></div></body></html>\n\`\`\`\n\nAdd your own API key in the **API Vault** to generate real artifacts with any model.${skillLine}`
    : `This is **Demo Mode** — a realistic simulated reply so you can test the full workspace without a key.\n\nYou asked:\n\n> ${prompt.slice(0, 240)}\n\nWhat already works here, 100% on your device:\n\n- **PII Shield** masks emails, IBANs, cards and client names before anything is sent, then restores them in the reply\n- **Skills Hub** applies niche system instructions in one click\n- **Artifacts** render HTML/SVG in a sandbox that cannot reach your keys\n- **Compare** runs one prompt across 2–3 models side by side\n\nPaste a free OpenRouter key in the **API Vault** (25+ \`:free\` models) and this same chat becomes a real model chat — still with zero VaultMind servers in between.${skillLine}`;
  const words = body.split(/(?<=\s)/);
  for (const w of words) {
    onToken(w);
    await new Promise((r) => setTimeout(r, 12));
  }
}

// ---- Live OpenRouter model catalogue (public endpoint, no key) ----
export interface LiveModel {
  id: string;
  name: string;
  free: boolean;
  promptPer1M: number;
  completionPer1M: number;
  contextLength?: number;
  description?: string;
  vision?: boolean;
  tools?: boolean;
}

const NON_CHAT_RE = /lyria|whisper|tts|dall-e|flux|stable-diffusion|imagen/i;

/** True for audio/music/image-only catalogue entries that cannot chat. */
export function isNonChatModel(m: {
  id?: string; name?: string;
  architecture?: { modality?: string; output_modalities?: string[] };
}): boolean {
  if (NON_CHAT_RE.test(`${m.id ?? ''} ${m.name ?? ''}`)) return true;
  const outputs = m.architecture?.output_modalities;
  if (outputs?.length && !outputs.includes('text')) return true;
  const modality = m.architecture?.modality ?? '';
  const arrow = modality.split('->')[1];
  if (arrow && !arrow.includes('text')) return true;
  return false;
}

export function parseOpenRouterModels(json: unknown): LiveModel[] {
  const data = (json as { data?: unknown[] })?.data;
  if (!Array.isArray(data)) return [];
  const out: LiveModel[] = [];
  for (const raw of data) {
    const m = raw as { id?: string; name?: string; description?: string; context_length?: number; pricing?: { prompt?: string; completion?: string }; architecture?: { modality?: string; input_modalities?: string[]; output_modalities?: string[] }; supported_parameters?: string[] };
    if (!m.id || isNonChatModel(m)) continue;
    const prompt = Number(m.pricing?.prompt ?? NaN) * 1_000_000;
    const completion = Number(m.pricing?.completion ?? NaN) * 1_000_000;
    // FREE only when both prices are exactly "0", or the id is a free route.
    const zeroPriced = m.pricing?.prompt !== undefined && m.pricing?.completion !== undefined
      && Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0;
    out.push({
      id: m.id,
      name: m.name || m.id,
      free: m.id === FREE_ROUTER_MODEL || m.id.endsWith(':free') || zeroPriced,
      promptPer1M: Number.isFinite(prompt) ? prompt : 0,
      completionPer1M: Number.isFinite(completion) ? completion : 0,
      contextLength: m.context_length,
      description: m.description,
      vision: Boolean(m.architecture?.input_modalities?.includes('image')),
      tools: Boolean(m.supported_parameters?.includes('tools')),
    });
  }
  return out.sort((a, b) => Number(b.free) - Number(a.free) || a.name.localeCompare(b.name));
}

export async function fetchOpenRouterModels(): Promise<LiveModel[]> {
  const res = await fetch('https://openrouter.ai/api/v1/models');
  if (!res.ok) throw new Error(`OpenRouter models endpoint returned ${res.status}.`);
  return parseOpenRouterModels(await res.json());
}


// ---- Live model discovery (TypingMind-style, on API key connect) ----
export const GEMINI_DEFAULT_MODEL = 'gemini-3.5-flash-lite';

const GEMINI_EXCLUDE_RE = /embedding|aqa|imagen|lyria|veo|tts/i;

/** Parse Google's /v1beta/models list into chat-capable Gemini models. */
export function parseGeminiModels(json: unknown): ModelInfo[] {
  const rows = (json as { models?: unknown[] })?.models;
  if (!Array.isArray(rows)) return [];
  const out: ModelInfo[] = [];
  for (const raw of rows) {
    const m = raw as {
      name?: string; displayName?: string; description?: string;
      inputTokenLimit?: number; supportedGenerationMethods?: string[];
    };
    const id = (m.name ?? '').replace(/^models\//, '').trim();
    if (!id || GEMINI_EXCLUDE_RE.test(id)) continue;
    if (!m.supportedGenerationMethods?.includes('generateContent')) continue;
    out.push({
      id,
      label: m.displayName?.trim() || id,
      contextLength: m.inputTokenLimit,
      description: m.description,
      vision: true,
      tools: true,
    });
  }
  return out;
}

const OPENAI_CHAT_RE = /^(gpt-|o1|o3|o4)/i;
const OPENAI_EXCLUDE_RE = /realtime|audio|tts|whisper|embedding|dall-e/i;

/** Parse an OpenAI-compatible /models list, filtered per provider. */
export function parseOpenAiCompatibleModels(provider: ProviderId, json: unknown): ModelInfo[] {
  const rows = (json as { data?: unknown[] })?.data;
  if (!Array.isArray(rows)) return [];
  const out: ModelInfo[] = [];
  for (const raw of rows) {
    const m = raw as { id?: string; name?: string; display_name?: string; context_length?: number; context_window?: number };
    const id = (m.id ?? '').trim();
    if (!id) continue;
    if (provider === 'openai' && (!OPENAI_CHAT_RE.test(id) || OPENAI_EXCLUDE_RE.test(id))) continue;
    if (provider !== 'openai' && isNonChatModel({ id, name: m.name })) continue;
    out.push({
      id,
      label: m.display_name?.trim() || m.name?.trim() || id,
      contextLength: m.context_length ?? m.context_window,
    });
  }
  return out;
}

/** Best active model to auto-select after discovery. */
export function bestLiveModel(provider: ProviderId, models: ModelInfo[]): ModelInfo | null {
  if (!models.length) return null;
  if (provider === 'gemini') {
    return models.find((m) => m.id === GEMINI_DEFAULT_MODEL)
      ?? models.find((m) => /flash/i.test(m.id) && !/preview|exp/i.test(m.id))
      ?? models.find((m) => /flash/i.test(m.id))
      ?? models[0];
  }
  if (provider === 'openrouter') {
    return models.find((m) => m.id === FREE_ROUTER_MODEL) ?? models[0];
  }
  const fallback = cleanDefaultModel(provider);
  return models.find((m) => m.id === fallback) ?? models[0];
}

/** HTTP 404 saying the model is gone — trigger a live refresh + switch. */
export function isRetiredModelError(status: number, message: string): boolean {
  return status === 404 && /no longer available|not found/i.test(message);
}

async function modelsFetch(url: string, headers: Record<string, string>): Promise<unknown> {
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new ProviderHttpError(res.status, formatProviderError(res.status, body));
  }
  return res.json();
}

/**
 * Fetch the real, currently active chat models for a connected key,
 * straight from the browser to the provider. Throws ProviderHttpError
 * on a rejected key so callers can warn without blocking chat.
 */
export async function fetchLiveModelsForProvider(
  provider: ProviderId, apiKey: string, customBaseUrl?: string,
): Promise<ModelInfo[]> {
  const key = apiKey.trim();
  if (provider === 'gemini') {
    const json = await modelsFetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`, {});
    return parseGeminiModels(json);
  }
  if (provider === 'openrouter') {
    const live = parseOpenRouterModels(await modelsFetch(
      'https://openrouter.ai/api/v1/models', openRouterHeaders(key)));
    const models: ModelInfo[] = live.map((m) => ({
      id: m.id, label: m.name, free: m.free,
      pricePer1M: m.free ? 0 : (m.promptPer1M + m.completionPer1M) / 2,
      contextLength: m.contextLength, description: m.description,
      vision: m.vision, tools: m.tools,
    }));
    if (!models.some((m) => m.id === FREE_ROUTER_MODEL)) {
      models.unshift({ ...PROVIDERS.openrouter.models[0] });
    }
    return models;
  }
  if (provider === 'anthropic') {
    const json = await modelsFetch('https://api.anthropic.com/v1/models', {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    });
    return parseOpenAiCompatibleModels(provider, json);
  }
  const base = (provider === 'custom'
    ? (customBaseUrl || 'http://localhost:11434/v1')
    : (PROVIDERS[provider].baseUrl ?? '')).replace(/\/$/, '');
  if (!base) return [];
  const json = await modelsFetch(`${base}/models`,
    key ? { Authorization: `Bearer ${key}` } : {});
  return parseOpenAiCompatibleModels(provider, json);
}

/**
 * Live-verify a pasted key BEFORE saving it: loads the provider's active
 * chat models with that key and throws ProviderHttpError when the key is
 * rejected (401/403). OpenRouter's /models list is public, so its key is
 * checked against /auth/key as well. Returns the live model list.
 */
export async function verifyApiKey(
  provider: ProviderId, apiKey: string, customBaseUrl?: string,
): Promise<ModelInfo[]> {
  const key = apiKey.trim();
  if (provider === 'openrouter' && key) {
    const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new ProviderHttpError(res.status, formatProviderError(res.status, body));
    }
  }
  return fetchLiveModelsForProvider(provider, key, customBaseUrl);
}
