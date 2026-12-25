// Model Context Protocol (MCP) endpoint registry helpers.
// VaultMind stores MCP URLs locally and can probe a Streamable-HTTP MCP
// endpoint with a JSON-RPC `initialize` call directly from the browser.
// Nothing is proxied: requests go from this device to the endpoint the
// user configured. Only connect endpoints you trust — an MCP server can
// expose tools that read or change data on the systems behind it.

export interface CuratedMcp {
  id: string;
  name: string;
  url: string;
  description: string;
  category: string;
}

export const CURATED_MCPS: CuratedMcp[] = [
  {
    id: 'mcp-github',
    name: 'GitHub MCP (remote)',
    url: 'https://api.githubcopilot.com/mcp/',
    description: 'Official GitHub remote MCP server: repos, issues, pull requests. Needs GitHub auth on the server side.',
    category: 'Developer',
  },
  {
    id: 'mcp-localhost',
    name: 'Localhost MCP Bridge',
    url: 'http://localhost:3000/mcp',
    description: 'A local MCP bridge on your own machine (filesystem, local tools). Data never leaves your device.',
    category: 'Local',
  },
  {
    id: 'mcp-custom',
    name: 'Custom Remote MCP',
    url: '',
    description: 'Any Streamable-HTTP / SSE MCP server URL you run or trust.',
    category: 'Custom',
  },
];

export function validateMcpUrl(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new Error('That is not a valid URL.');
  }
  const isLocal = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  if (u.protocol !== 'https:' && !(isLocal && u.protocol === 'http:')) {
    throw new Error('MCP endpoints must use https:// (http:// is allowed only for localhost).');
  }
  return u.toString();
}

export interface McpProbeResult {
  ok: boolean;
  detail: string;
}

/** Probe an MCP endpoint with JSON-RPC initialize. Browser-direct, no proxy. */
export async function probeMcpEndpoint(url: string): Promise<McpProbeResult> {
  const target = validateMcpUrl(url);
  try {
    const res = await fetch(target, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'VaultMind', version: '1.5.0' },
        },
      }),
    });
    const text = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403) {
      return { ok: false, detail: `Endpoint reachable but requires authentication (HTTP ${res.status}).` };
    }
    if (!res.ok) return { ok: false, detail: `Endpoint answered HTTP ${res.status}.` };
    const nameMatch = text.match(/"name"\s*:\s*"([^"]+)"/);
    return {
      ok: true,
      detail: nameMatch ? `Connected — server reports "${nameMatch[1]}".` : 'Connected — initialize handshake answered.',
    };
  } catch (e) {
    return {
      ok: false,
      detail: e instanceof Error
        ? `Could not reach endpoint from the browser (${e.message}). CORS or offline server are the usual causes.`
        : 'Could not reach endpoint.',
    };
  }
}
