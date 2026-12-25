export type ProviderId =
  | 'openrouter' | 'openai' | 'anthropic' | 'gemini'
  | 'deepseek' | 'mistral' | 'groq' | 'custom';

export interface MessageAttachment {
  name: string;
  mime: string;
  size: number;
  kind: 'image' | 'document' | 'audio' | 'video' | 'file';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: number;
  model?: string;
  tokens?: number;
  costEur?: number;
  maskedCount?: number;
  note?: string;
  /** Error bubbles are shown to the user but never sent back to any LLM. */
  isError?: boolean;
  /** Set on a retired-model error: one-click switch to the latest live model. */
  retiredSwitch?: { provider: ProviderId; model: string; label: string };
  /** Attachment metadata only — file bytes are never persisted. */
  attachments?: MessageAttachment[];
}

export interface Chat {
  id: string;
  title: string;
  folderId: string | null;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface Folder {
  id: string;
  name: string;
  instructions: string;
}

export interface Skill {
  id: string;
  name: string;
  category: string;
  description: string;
  instructions: string;
  builtIn: boolean;
}

export interface SavedPrompt {
  id: string;
  title: string;
  body: string;
  description?: string;
  tags?: string[];
  favorite?: boolean;
}

export interface PluginState {
  piiShield: boolean;
  docReader: boolean;
  artifacts: boolean;
  githubReader: boolean;
  promptOptimizer: boolean;
  mermaid: boolean;
  chatExport: boolean;
  structuredOutput: boolean;
}

export type PluginKey = keyof PluginState;

export interface ModelParams {
  temperature: number;
  topP: number;
  maxTokens: number;
}

export interface CustomModel {
  provider: ProviderId;
  id: string;
  label: string;
}

export interface McpServer {
  id: string;
  name: string;
  url: string;
  description: string;
  enabled: boolean;
  curated?: boolean;
}

export interface Settings {
  provider: ProviderId;
  model: string;
  customBaseUrl: string;
  demoMode: boolean;
  currency: 'EUR' | 'USD' | 'GBP';
  stream: boolean;
  customPiiTerms: string;
  customModels: Partial<Record<ProviderId, string>>;
  /** Global generation defaults (Models → Global Settings). */
  temperature: number;
  topP: number;
  maxTokens: number;
  systemPrompt: string;
  /** Per-model parameter overrides, key = `${provider}:${modelId}`. */
  modelParams: Record<string, ModelParams>;
  /** Model keys (`provider:modelId`) switched OFF in the Models view. */
  disabledModels: string[];
  /** User-added models shown in the catalogue. */
  customModelList: CustomModel[];
  /** Installed plugin keys; PluginState holds their on/off state. */
  installedPlugins: PluginKey[];
  /** Connected MCP endpoints (remote HTTP/SSE or localhost bridges). */
  mcpServers: McpServer[];
  density: 'comfortable' | 'compact';
  /** Extra instruction prepended by the Prompt Optimizer. */
  optimizerPrompt: string;
}

export type ApiKeys = Partial<Record<ProviderId, string>>;

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
