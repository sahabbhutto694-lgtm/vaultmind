import { useId } from 'react';
import {
  Briefcase, ChartColumn, Clapperboard, CodeXml, FileDown, FileText,
  GitBranch, GraduationCap, HeartPulse, LayoutDashboard, Network, Palette,
  PenLine, PlugZap, Puzzle, ShieldCheck, Sparkles, Table2, TrendingUp,
  Wallet, WandSparkles, Workflow,
  type LucideIcon,
} from 'lucide-react';
import type { PluginKey, ProviderId } from '../types';

/**
 * Circular brand badges + icon tiles (TypingMind-style).
 *
 * API:
 *   <ProviderLogo provider="openai" size={32} />
 *   <ModelLogo provider="openrouter" modelId="meta-llama/llama-3.3-70b" size={28} />
 *   <PluginTile pluginKey="piiShield" />   // 40px rounded-xl tile
 *   <SkillTile category="Coding & Dev" />  // 40px rounded-xl tile
 *   <McpTile />                            // 40px rounded-xl tile
 *
 * All marks are small hand-drawn inline SVGs (no image assets, no network).
 * `size` is the badge diameter in px (default 32; tiles default 40).
 */

/** Brands we can draw: every provider, plus model families seen via OpenRouter/custom. */
export type BrandId = ProviderId | 'meta' | 'qwen';

const BRAND_LABEL: Record<BrandId, string> = {
  openrouter: 'OpenRouter',
  openai: 'OpenAI',
  anthropic: 'Anthropic Claude',
  gemini: 'Google Gemini',
  deepseek: 'DeepSeek',
  mistral: 'Mistral',
  groq: 'Groq',
  custom: 'Custom / Ollama',
  meta: 'Meta Llama',
  qwen: 'Qwen',
};

/** Guess the brand behind a model id (e.g. an OpenRouter "anthropic/claude-…" id). */
export function brandForModel(provider: ProviderId, modelId?: string): BrandId {
  const id = (modelId ?? '').toLowerCase();
  if (id) {
    if (/(^|[/_-])(meta-?llama|llama)/.test(id) || id.includes('meta-llama')) return 'meta';
    if (id.includes('qwen')) return 'qwen';
    if (id.includes('deepseek')) return 'deepseek';
    if (id.includes('claude') || id.includes('anthropic')) return 'anthropic';
    if (id.includes('gemini') || id.includes('google/') || id.includes('gemma')) return 'gemini';
    if (id.includes('mistral') || id.includes('mixtral') || id.includes('codestral') || id.includes('ministral')) return 'mistral';
    if (id.includes('gpt') || id.includes('openai') || id.includes('chatgpt') || /(^|[/_-])o[134](-|$)/.test(id)) return 'openai';
    if (id.includes('groq')) return 'groq';
    if (id.includes('ollama')) return 'custom';
  }
  return provider;
}

function BrandMark({ brand }: { brand: BrandId }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  switch (brand) {
    case 'openai':
      // Black badge, white interlocking knot of six petals.
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
          <circle cx="24" cy="24" r="24" fill="#000" />
          <g fill="none" stroke="#fff" strokeWidth="2.6">
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <ellipse key={deg} cx="24" cy="15.5" rx="5.2" ry="8.5" transform={`rotate(${deg} 24 24)`} />
            ))}
          </g>
        </svg>
      );
    case 'anthropic':
      // Peach (#D97757) badge, cream Claude-style sunburst.
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
          <circle cx="24" cy="24" r="24" fill="#D97757" />
          <g stroke="#FFF7ED" strokeWidth="3.4" strokeLinecap="round">
            {[0, 30, 60, 90, 120, 150].map((deg) => (
              <line key={deg} x1="24" y1="11" x2="24" y2="37" transform={`rotate(${deg} 24 24)`} />
            ))}
          </g>
          <circle cx="24" cy="24" r="3.2" fill="#FFF7ED" />
        </svg>
      );
    case 'gemini':
      // Light badge, four-point gradient sparkle.
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
          <defs>
            <linearGradient id={`gem-${uid}`} x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#4285F4" />
              <stop offset="0.55" stopColor="#9B72CB" />
              <stop offset="1" stopColor="#D96570" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="24" fill="#EEF2FF" />
          <path
            d="M24 7c1.6 9.4 7.6 15.4 17 17-9.4 1.6-15.4 7.6-17 17-1.6-9.4-7.6-15.4-17-17 9.4-1.6 15.4-7.6 17-17Z"
            fill={`url(#gem-${uid})`}
          />
        </svg>
      );
    case 'openrouter':
      // Amber badge, white routing nodes.
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
          <circle cx="24" cy="24" r="24" fill="#F59E0B" />
          <g fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round">
            <path d="M15 35V22a4 4 0 0 1 4-4h4" />
            <path d="M23 18h6a4 4 0 0 1 4 4v2" />
            <path d="M15 35h18" strokeDasharray="0.1 6" />
          </g>
          <circle cx="15" cy="35" r="3.6" fill="#fff" />
          <circle cx="33" cy="28" r="3.6" fill="#fff" />
          <circle cx="33" cy="13" r="3" fill="#FFFBEB" />
          <path d="M33 16v5" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'deepseek':
      // Blue badge, white whale-ish swirl.
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
          <circle cx="24" cy="24" r="24" fill="#4D6BFE" />
          <path
            d="M36.5 15.5c-4.8-2.6-12.4-1.8-17.6 2.2-4.4 3.4-6.7 8.3-5.9 12.6.7 3.9 3.9 6.2 8.3 6.2 6.9 0 13.5-5.2 15.4-12.1.3-1.1-.9-1.9-1.9-1.3-2.9 1.9-6.4 2.7-9.6 2.2 3.4-2.2 7.6-3.4 11.3-3.2 1.2.1 1.6-1.5.6-2.2l-.6-.4Z"
            fill="#fff"
          />
          <circle cx="30.5" cy="24.5" r="1.8" fill="#4D6BFE" />
        </svg>
      );
    case 'meta':
      // Indigo badge, white Meta loop (Llama models).
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
          <defs>
            <linearGradient id={`meta-${uid}`} x1="8" y1="34" x2="40" y2="14" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#7DD3FC" />
              <stop offset="1" stopColor="#C4B5FD" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="24" fill="#4338CA" />
          <path
            d="M14.5 33.5c-3.4 0-5.5-2.6-5.5-6 0-5.4 4.6-12 9.2-12 3.2 0 4.7 2.7 6.3 6.1l2.6 5.4c1.3 2.8 3 4.5 5.2 4.5 3.9 0 6.7-4.9 6.7-10.2 0-1.2-.2-2.4-.6-3.5"
            fill="none"
            stroke={`url(#meta-${uid})`}
            strokeWidth="4.4"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'qwen':
      // Violet badge, white Q swirl.
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
          <circle cx="24" cy="24" r="24" fill="#6D28D9" />
          <path
            d="M24 12a12 12 0 1 0 8.5 20.5L38 38l-2.2-6.4A12 12 0 0 0 24 12Z"
            fill="none" stroke="#fff" strokeWidth="3.6" strokeLinejoin="round"
          />
          <path d="M19 24c2.8-4.4 7.2-4.4 10 0-2.8 4.4-7.2 4.4-10 0Z" fill="#C4B5FD" />
        </svg>
      );
    case 'mistral':
      // Light badge, orange pixel "M" steps.
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
          <circle cx="24" cy="24" r="24" fill="#FFF7ED" />
          <g>
            <rect x="11" y="13" width="5.2" height="5.2" fill="#FFAF00" />
            <rect x="31.8" y="13" width="5.2" height="5.2" fill="#FFAF00" />
            <rect x="16.2" y="18.2" width="5.2" height="5.2" fill="#FF8205" />
            <rect x="26.6" y="18.2" width="5.2" height="5.2" fill="#FF8205" />
            <rect x="21.4" y="23.4" width="5.2" height="5.2" fill="#FF7000" />
            <rect x="11" y="18.2" width="5.2" height="16.6" fill="#FF7000" />
            <rect x="31.8" y="18.2" width="5.2" height="16.6" fill="#FF7000" />
          </g>
        </svg>
      );
    case 'groq':
      // Orange/red badge, white speed bolt.
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
          <defs>
            <linearGradient id={`groq-${uid}`} x1="10" y1="8" x2="38" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#F97316" />
              <stop offset="1" stopColor="#DC2626" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="24" fill={`url(#groq-${uid})`} />
          <path d="M27.5 8 13 27h8.5L19 40 34.5 20H26l1.5-12Z" fill="#fff" />
        </svg>
      );
    case 'custom':
    default:
      // Slate badge, terminal prompt (Custom / Ollama / unknown).
      return (
        <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden>
          <circle cx="24" cy="24" r="24" fill="#334155" />
          <path d="M14 17l8 7-8 7" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="25" y1="32" x2="35" y2="32" stroke="#34D399" strokeWidth="3.6" strokeLinecap="round" />
        </svg>
      );
  }
}

function CircularBadge({ brand, size, className }: { brand: BrandId; size: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={BRAND_LABEL[brand]}
      title={BRAND_LABEL[brand]}
      className={`inline-flex shrink-0 select-none overflow-hidden rounded-full ring-1 ring-black/5 dark:ring-white/10 ${className ?? ''}`}
      style={{ width: size, height: size }}
    >
      <BrandMark brand={brand} />
    </span>
  );
}

/** Circular logo for a provider (28–32px typical). */
export function ProviderLogo({
  provider, size = 32, className,
}: {
  provider: ProviderId;
  size?: number;
  className?: string;
}) {
  return <CircularBadge brand={provider} size={size} className={className} />;
}

/**
 * Circular logo for a model: the brand is read from the model id first
 * (llama/meta, qwen, deepseek, claude, gpt/openai, gemini/google, mistral…),
 * falling back to the provider the model is served through.
 */
export function ModelLogo({
  provider, modelId, size = 32, className,
}: {
  provider: ProviderId;
  modelId?: string;
  size?: number;
  className?: string;
}) {
  return <CircularBadge brand={brandForModel(provider, modelId)} size={size} className={className} />;
}

// ---- Icon tiles (Plugins / Skills / MCP) ----

interface TileSpec { icon: LucideIcon; cls: string }

const PLUGIN_TILES: Record<PluginKey, TileSpec> = {
  piiShield: { icon: ShieldCheck, cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  docReader: { icon: FileText, cls: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300' },
  artifacts: { icon: LayoutDashboard, cls: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
  githubReader: { icon: GitBranch, cls: 'bg-slate-200 text-slate-800 dark:bg-white/10 dark:text-slate-200' },
  promptOptimizer: { icon: WandSparkles, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  mermaid: { icon: Workflow, cls: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300' },
  chatExport: { icon: FileDown, cls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  structuredOutput: { icon: Table2, cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' },
};

function skillTileSpec(category: string): TileSpec {
  const c = category.toLowerCase();
  if (/video|youtube|film/.test(c)) return { icon: Clapperboard, cls: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300' };
  if (/graphic|design|image|art/.test(c)) return { icon: Palette, cls: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' };
  if (/cod|dev|program|software/.test(c)) return { icon: CodeXml, cls: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300' };
  if (/seo|marketing|growth|social/.test(c)) return { icon: TrendingUp, cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' };
  if (/freelance|gdpr|business|legal|client/.test(c)) return { icon: Briefcase, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' };
  if (/writ|content|copy/.test(c)) return { icon: PenLine, cls: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300' };
  if (/data|analytic|chart/.test(c)) return { icon: ChartColumn, cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' };
  if (/educat|learn|study/.test(c)) return { icon: GraduationCap, cls: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' };
  if (/health|fitness|medical/.test(c)) return { icon: HeartPulse, cls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' };
  if (/financ|money|invest/.test(c)) return { icon: Wallet, cls: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' };
  if (/privacy|security/.test(c)) return { icon: ShieldCheck, cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' };
  return { icon: Sparkles, cls: 'bg-canvas text-sub dark:bg-white/5 dark:text-slate-300' };
}

function Tile({ spec, size, className }: { spec: TileSpec; size: number; className?: string }) {
  const Icon = spec.icon;
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-xl ${spec.cls} ${className ?? ''}`}
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.52)} strokeWidth={1.75} />
    </span>
  );
}

/** 40px rounded-xl tile for a built-in plugin. */
export function PluginTile({
  pluginKey, size = 40, className,
}: {
  pluginKey: PluginKey | string;
  size?: number;
  className?: string;
}) {
  const spec = PLUGIN_TILES[pluginKey as PluginKey] ?? {
    icon: Puzzle,
    cls: 'bg-canvas text-sub dark:bg-white/5 dark:text-slate-300',
  };
  return <Tile spec={spec} size={size} className={className} />;
}

/** 40px rounded-xl tile for a skill category (free-text category is fine). */
export function SkillTile({
  category, size = 40, className,
}: {
  category: string;
  size?: number;
  className?: string;
}) {
  return <Tile spec={skillTileSpec(category ?? '')} size={size} className={className} />;
}

/** 40px rounded-xl tile for an MCP server. */
export function McpTile({ size = 40, className }: { size?: number; className?: string } = {}) {
  return (
    <Tile
      spec={{ icon: PlugZap, cls: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300' }}
      size={size}
      className={className}
    />
  );
}

// Re-exported so tile consumers can fall back to a network glyph if they prefer it.
export { Network as McpNetworkIcon };
