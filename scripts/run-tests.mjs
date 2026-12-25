// Logic tests: bundle TS core modules with esbuild, run in Node.
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert';

const out = join(mkdtempSync(join(tmpdir(), 'vm-test-')), 'bundle.mjs');
await build({
  stdin: {
    contents: `
      export { maskPii, restorePii } from './src/core/pii/pii.ts';
      export { encryptText, decryptText } from './src/core/crypto/vault.ts';
      export { parseSkillMarkdown, BUILT_IN_SKILLS } from './src/core/skills/skills.ts';
      export { optimizePrompt, extractStructured, structuredToCsv, structuredToJson, chatToMarkdown } from './src/core/plugins/plugins.ts';
      export { parseOpenRouterModels, openRouterHeaders, formatProviderError, shouldAutoFallback, FREE_ROUTER_MODEL, AUTO_FALLBACK_NOTE } from './src/core/providers/providers.ts';
      export { buildSnapshot, parseSnapshot } from './src/core/share/snapshot.ts';
      export { estimateTokens, PROVIDERS, PROVIDER_ORDER, formatContext } from './src/core/providers/providers.ts';
      export { validateMcpUrl, CURATED_MCPS } from './src/core/plugins/mcp.ts';
      export { PLUGIN_CATALOG, PREINSTALLED_PLUGINS } from './src/core/plugins/plugins.ts';
    `,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent',
});
const m = await import(out);
let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok -', name); };

// PII masking
const sample = 'Mail anna@acme.de, IBAN DE89 3704 0044 0532 0130 00, card 4242 4242 4242 4242, call +49 171 2345678. Acme GmbH again anna@acme.de';
const r = m.maskPii(sample, ['Acme GmbH']);
check('email masked + consistent token', () => {
  assert.ok(!r.masked.includes('anna@acme.de'));
  assert.strictEqual((r.masked.match(/\[EMAIL_1\]/g) || []).length, 2);
});
check('IBAN masked', () => assert.ok(!r.masked.includes('DE89')));
check('card masked (Luhn valid)', () => assert.ok(!r.masked.includes('4242')));
check('custom term masked', () => assert.ok(!/Acme GmbH/i.test(r.masked)));
check('restore round-trip', () => assert.strictEqual(m.restorePii(r.masked, r.mapping), sample));
check('non-Luhn number not masked as card', () => {
  const x = m.maskPii('order 1234 5678 9012 3456 done');
  assert.ok(!x.masked.includes('[CARD_'));
});

// Crypto vault
const blob = await m.encryptText('{"openai":"sk-test"}', 'correct horse battery');
check('encrypt/decrypt round-trip', async () => {});
assert.strictEqual(await m.decryptText(blob, 'correct horse battery'), '{"openai":"sk-test"}');
passed++; console.log('ok - decrypt matches');
let wrongFailed = false;
try { await m.decryptText(blob, 'wrong passphrase'); } catch { wrongFailed = true; }
check('wrong passphrase rejected', () => assert.ok(wrongFailed));
check('ciphertext does not contain key', () => assert.ok(!JSON.stringify(blob).includes('sk-test')));

// Skills
check('25 built-in skills, 5 categories', () => {
  assert.strictEqual(m.BUILT_IN_SKILLS.length, 25);
  assert.strictEqual(new Set(m.BUILT_IN_SKILLS.map((s) => s.category)).size, 5);
});
const parsed = m.parseSkillMarkdown('---\nname: Test Skill\ndescription: Does things\n---\nYou are helpful.', 'https://raw.githubusercontent.com/x/y/main/SKILL.md');
check('SKILL.md frontmatter parsed', () => {
  assert.strictEqual(parsed.name, 'Test Skill');
  assert.strictEqual(parsed.instructions, 'You are helpful.');
});

// Plugins / providers
check('prompt optimizer structures prompt', () => assert.ok(m.optimizePrompt('write a poem').includes('## Task')));
check('token estimate sane', () => assert.ok(m.estimateTokens('hello world') >= 2));


// V1.5: live models parsing
const live = m.parseOpenRouterModels({ data: [
  { id: 'vendor/model:free', name: 'Free One', pricing: { prompt: '0', completion: '0' } },
  { id: 'vendor/paid', name: 'Paid One', pricing: { prompt: '0.000001', completion: '0.000002' } },
]});
check('live models parsed + pricing per 1M', () => {
  assert.strictEqual(live.length, 2);
  assert.strictEqual(live[0].free, true);
  assert.strictEqual(live[1].promptPer1M, 1);
  assert.strictEqual(live[1].completionPer1M, 2);
});
const tbl = m.extractStructured('Here:\n\n| Name | City |\n|---|---|\n| Anna | Berlin |\n| "Bob, Jr" | Paris |');
check('markdown table extracted', () => {
  assert.deepStrictEqual(tbl.headers, ['Name', 'City']);
  assert.strictEqual(tbl.rows.length, 2);
});
check('csv quoting', () => assert.ok(m.structuredToCsv(tbl).includes('"""Bob, Jr""",Paris')));
check('json extraction', () => {
  const j = m.extractStructured('```json\n[{"a":1,"b":"x"}]\n```');
  assert.deepStrictEqual(JSON.parse(m.structuredToJson(j)), [{ a: '1', b: 'x' }]);
});
check('list extraction', () => assert.strictEqual(m.extractStructured('- one\n- two').rows.length, 2));
check('chat markdown export', () => assert.ok(m.chatToMarkdown('T', [{ role: 'user', content: 'hi' }]).includes('## You')));
const snap = m.buildSnapshot([{ id: '1', title: 'Mail anna@acme.de', folderId: null, createdAt: 1, updatedAt: 1,
  messages: [{ id: 'm', role: 'user', content: 'IBAN DE89 3704 0044 0532 0130 00', createdAt: 1 }] }], null, true, []);
check('snapshot strips PII, no keys', () => {
  const txt = JSON.stringify(snap);
  assert.ok(!txt.includes('anna@acme.de') && !txt.includes('DE89'));
  assert.strictEqual(m.parseSnapshot(snap).chats.length, 1);
});

// Redesign: providers, plugins, MCP
check('8 providers incl DeepSeek/Mistral/Groq with base URLs', () => {
  assert.strictEqual(m.PROVIDER_ORDER.length, 8);
  for (const id of ['deepseek', 'mistral', 'groq']) {
    assert.ok(m.PROVIDERS[id].baseUrl.startsWith('https://'));
    assert.ok(m.PROVIDERS[id].models.length >= 2);
  }
});
check('context formatting', () => {
  assert.strictEqual(m.formatContext(128000), '128K');
  assert.strictEqual(m.formatContext(1000000), '1M');
});
check('plugin catalog 8, 0 preinstalled', () => {
  assert.strictEqual(m.PLUGIN_CATALOG.length, 8);
  assert.strictEqual(m.PREINSTALLED_PLUGINS.length, 0);
});
check('MCP url validation https/localhost only', () => {
  assert.ok(m.validateMcpUrl('https://example.com/mcp'));
  assert.ok(m.validateMcpUrl('http://localhost:3000/mcp'));
  assert.throws(() => m.validateMcpUrl('http://evil.example/mcp'));
  assert.throws(() => m.validateMcpUrl('not a url'));
  assert.ok(m.CURATED_MCPS.length >= 3);
});

check('store counts 8 plugins / 3+ MCPs / 25 skills, zero preinstalled', () => {
  assert.strictEqual(m.PLUGIN_CATALOG.length, 8);
  assert.ok(m.CURATED_MCPS.length >= 3);
  assert.strictEqual(m.BUILT_IN_SKILLS.length, 25);
  assert.strictEqual(m.PREINSTALLED_PLUGINS.length, 0);
});
check('OpenRouter headers auth/referer/title', () => {
  const h = m.openRouterHeaders('sk-or-test', 'https://example.github.io');
  assert.strictEqual(h.Authorization, 'Bearer sk-or-test');
  assert.strictEqual(h['Content-Type'], 'application/json');
  assert.strictEqual(h['HTTP-Referer'], 'https://example.github.io');
  assert.strictEqual(h['X-Title'], 'VaultMind');
});
check('429/401 errors readable with hint', () => {
  const r = m.formatProviderError(429, JSON.stringify({ error: { message: 'Rate limit exceeded' } }));
  assert.ok(r.includes('429') && r.includes('Rate limit exceeded') && r.includes('Try another'));
  const u = m.formatProviderError(401, JSON.stringify({ error: { message: 'No auth credentials found' } }));
  assert.ok(u.includes('401') && u.includes('Models'));
});


check('auto-fallback only OpenRouter :free on 429', () => {
  assert.strictEqual(m.FREE_ROUTER_MODEL, 'openrouter/free');
  assert.ok(m.AUTO_FALLBACK_NOTE.includes('Auto-switched to Free Models Router'));
  assert.strictEqual(m.shouldAutoFallback('openrouter', 'deepseek/deepseek-chat-v3-0324:free', 429), true);
  assert.strictEqual(m.shouldAutoFallback('openrouter', 'openai/gpt-4o-mini', 429), false);
  assert.strictEqual(m.shouldAutoFallback('openrouter', 'x/y:free', 401), false);
  assert.strictEqual(m.shouldAutoFallback('openai', 'x/y:free', 429), false);
  assert.strictEqual(m.shouldAutoFallback('openrouter', 'openrouter/free', 429), false);
});
console.log(`\nALL ${passed} TESTS PASS`);
