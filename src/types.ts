export type ProviderId = 'openrouter' | 'openai' | 'anthropic' | 'gemini' | 'custom';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: number;
  model?: string;
  tokens?: number;
  costEur?: number;
  maskedCount?: number;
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

export interface Settings {
  provider: ProviderId;
  model: string;
  customBaseUrl: string;
  demoMode: boolean;
  currency: 'EUR' | 'USD';
  customPiiTerms: string;
  customModels: Partial<Record<ProviderId, string>>;
}

export type ApiKeys = Partial<Record<ProviderId, string>>;

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
