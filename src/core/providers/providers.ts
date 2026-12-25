import type { ProviderId } from '../../types';

export interface ModelInfo {
  id: string;
  label: string;
  free?: boolean;
  /** rough USD per 1M tokens (input+output blended) for estimate only */
  pricePer1M?: number;
}

export const PROVIDERS: Record<ProviderId, { label: string; keyHint: string; models: ModelInfo[] }> = {
  openrouter: {
    label: 'OpenRouter',
    keyHint: 'sk-or-… (free :free models available)',
    models: [
      { id: 'deepseek/deepseek-chat-v3-0324:free', label: 'DeepSeek V3 (free)', free: true, pricePer1M: 0 },
      { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (free)', free: true, pricePer1M: 0 },
      { id: 'google/gemini-2.0-flash-exp:free', label: 'Gemini 2.0 Flash (free)', free: true, pricePer1M: 0 },
      { id: 'qwen/qwen3-235b-a22b:free', label: 'Qwen3 235B (free)', free: true, pricePer1M: 0 },
      { id: 'openai/gpt-4o-mini', label: 'GPT-4o mini', pricePer1M: 0.4 },
      { id: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4', pricePer1M: 9 },
      { id: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash', pricePer1M: 0.6 },
    ],
  },
  openai: {
    label: 'OpenAI',
    keyHint: 'sk-…',
    models: [
      { id: 'gpt-4o-mini', label: 'GPT-4o mini', pricePer1M: 0.4 },
      { id: 'gpt-4o', label: 'GPT-4o', pricePer1M: 6 },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', pricePer1M: 0.8 },
    ],
  },
  anthropic: {
    label: 'Anthropic Claude',
    keyHint: 'sk-ant-…',
    models: [
      { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', pricePer1M: 9 },
      { id: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku', pricePer1M: 2.4 },
    ],
  },
  gemini: {
    label: 'Google Gemini',
    keyHint: 'AIza…',
    models: [
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', pricePer1M: 0.6 },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', pricePer1M: 5 },
    ],
  },
  custom: {
    label: 'Custom / Ollama',
    keyHint: 'optional for local Ollama',
    models: [
      { id: 'llama3.1', label: 'llama3.1 (Ollama)', free: true, pricePer1M: 0 },
      { id: 'mistral', label: 'mistral (Ollama)', free: true, pricePer1M: 0 },
      { id: 'qwen2.5', label: 'qwen2.5 (Ollama)', free: true, pricePer1M: 0 },
    ],
  },
};

export interface StreamRequest {
  provider: ProviderId;
  model: string;
  apiKey: string;
  customBaseUrl: string;
  system: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  onToken: (text: string) => void;
  signal?: AbortSignal;
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateCostEur(provider: ProviderId, model: string, tokens: number): number {
  const info = PROVIDERS[provider].models.find((m) => m.id === model);
  const usd = ((info?.pricePer1M ?? 1) * tokens) / 1_000_000;
  return usd * 0.92;
}

async function readSse(res: Response, extract: (json: unknown) => string, onToken: (t: string) => void) {
  if (!res.ok || !res.body) {
    const body = await res.text().catch(() => '');
    throw new Error(`Provider error ${res.status}: ${body.slice(0, 300)}`);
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

export async function streamChat(req: StreamRequest): Promise<void> {
  const { provider, model, apiKey, system, messages, onToken, signal } = req;
  const all = system
    ? [{ role: 'system' as const, content: system }, ...messages]
    : messages;

  if (provider === 'openrouter' || provider === 'openai' || provider === 'custom') {
    const base =
      provider === 'openrouter'
        ? 'https://openrouter.ai/api/v1'
        : provider === 'openai'
          ? 'https://api.openai.com/v1'
          : (req.customBaseUrl || 'http://localhost:11434/v1').replace(/\/$/, '');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model, messages: all, stream: true }),
      signal,
    });
    await readSse(res, openAiDelta, onToken);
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
      body: JSON.stringify({ model, max_tokens: 4096, system, messages, stream: true }),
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

  // Gemini
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: system ? { parts: [{ text: system }] } : undefined,
        contents: messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
      }),
      signal,
    },
  );
  await readSse(
    res,
    (j) => {
      const o = j as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      return o.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    },
    onToken,
  );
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
}

export function parseOpenRouterModels(json: unknown): LiveModel[] {
  const data = (json as { data?: unknown[] })?.data;
  if (!Array.isArray(data)) return [];
  const out: LiveModel[] = [];
  for (const raw of data) {
    const m = raw as { id?: string; name?: string; context_length?: number; pricing?: { prompt?: string; completion?: string } };
    if (!m.id) continue;
    const prompt = Number(m.pricing?.prompt ?? 0) * 1_000_000;
    const completion = Number(m.pricing?.completion ?? 0) * 1_000_000;
    out.push({
      id: m.id,
      name: m.name || m.id,
      free: m.id.endsWith(':free') || (prompt === 0 && completion === 0),
      promptPer1M: Number.isFinite(prompt) ? prompt : 0,
      completionPer1M: Number.isFinite(completion) ? completion : 0,
      contextLength: m.context_length,
    });
  }
  return out.sort((a, b) => Number(b.free) - Number(a.free) || a.name.localeCompare(b.name));
}

export async function fetchOpenRouterModels(): Promise<LiveModel[]> {
  const res = await fetch('https://openrouter.ai/api/v1/models');
  if (!res.ok) throw new Error(`OpenRouter models endpoint returned ${res.status}.`);
  return parseOpenRouterModels(await res.json());
}
