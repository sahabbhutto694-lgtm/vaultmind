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
      export { PLUGIN_CATALOG, PREINSTALLED_PLUGINS, attachmentKind, formatBytes } from './src/core/plugins/plugins.ts';
      export { toHistory, toOpenAiContent, toAnthropicContent, toGeminiParts, isFreeModel, formatCost, estimateCostEur, isNonChatModel } from './src/core/providers/providers.ts';
      export { autoSwitchPatch, defaultModelFor } from './src/store/store.ts';
      export { looksLikeApiKey, isValidModelId, sanitizeModelId, geminiGenerateContentUrl, geminiKeyWarning, GEMINI_KEY_WARNING, API_KEY_AS_MODEL_MESSAGE, parseGeminiModels, parseOpenAiCompatibleModels, bestLiveModel, isRetiredModelError, GEMINI_DEFAULT_MODEL, shouldGeminiAutoRetry, nextGeminiModel, connectErrorMessage } from './src/core/providers/providers.ts';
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
check('live catalogue excludes non-chat models', () => {
  const rows = m.parseOpenRouterModels({ data: [
    { id: 'google/lyria-3', name: 'Lyria', pricing: { prompt: '0', completion: '0' } },
    { id: 'openai/whisper-1', name: 'Whisper', pricing: { prompt: '0', completion: '0' } },
    { id: 'vendor/tts-1', name: 'TTS', pricing: { prompt: '0', completion: '0' } },
    { id: 'vendor/flux-pro', name: 'Flux', pricing: { prompt: '0', completion: '0' } },
    { id: 'vendor/music', name: 'Music', architecture: { output_modalities: ['audio'] }, pricing: { prompt: '0', completion: '0' } },
    { id: 'vendor/img', name: 'Img', architecture: { modality: 'text->image' }, pricing: { prompt: '0', completion: '0' } },
    { id: 'vendor/chat', name: 'Chat', architecture: { modality: 'text+image->text', output_modalities: ['text'] }, pricing: { prompt: '0.000001', completion: '0.000002' } },
  ]});
  assert.deepStrictEqual(rows.map((x) => x.id), ['vendor/chat']);
});
check('FREE badge only zero/zero or free route', () => {
  const rows = m.parseOpenRouterModels({ data: [
    { id: 'a/half', name: 'Half', pricing: { prompt: '0', completion: '0.000002' } },
    { id: 'a/zero', name: 'Zero', pricing: { prompt: '0', completion: '0' } },
    { id: 'a/none', name: 'None' },
    { id: 'openrouter/free', name: 'Router', pricing: { prompt: '0.000001', completion: '0.000001' } },
  ]});
  const byId = Object.fromEntries(rows.map((x) => [x.id, x.free]));
  assert.strictEqual(byId['a/half'], false);
  assert.strictEqual(byId['a/zero'], true);
  assert.strictEqual(byId['a/none'], false);
  assert.strictEqual(byId['openrouter/free'], true);
});
check('error bubbles excluded from history', () => {
  const h = m.toHistory([
    { role: 'user', content: 'hi' },
    { role: 'assistant', content: '**Error:** Rate limit (429)', isError: true },
    { role: 'assistant', content: '**Error:** legacy bubble' },
    { role: 'system', content: 'sys' },
    { role: 'assistant', content: 'real answer' },
    { role: 'assistant', content: '' },
  ]);
  assert.deepStrictEqual(h.map((x) => x.content), ['hi', 'real answer']);
});
check('multimodal parts per provider dialect', () => {
  const msg = { role: 'user', content: 'look', parts: [
    { type: 'text', text: 'look' },
    { type: 'image', mime: 'image/png', data: 'AAAA' },
    { type: 'file', mime: 'audio/mpeg', data: 'BBBB', name: 'a.mp3' },
  ]};
  const oa = m.toOpenAiContent(msg);
  assert.strictEqual(oa[1].type, 'image_url');
  assert.ok(oa[1].image_url.url.startsWith('data:image/png;base64,AAAA'));
  const an = m.toAnthropicContent(msg);
  assert.strictEqual(an[1].source.media_type, 'image/png');
  const ge = m.toGeminiParts(msg);
  assert.strictEqual(ge[1].inlineData.mimeType, 'image/png');
  assert.strictEqual(ge[2].inlineData.mimeType, 'audio/mpeg');
  assert.strictEqual(m.toOpenAiContent({ role: 'user', content: 'plain' }), 'plain');
});
check('auto-switch provider on key connect', () => {
  const base = { provider: 'openrouter', model: 'openrouter/free', demoMode: true };
  const patch = m.autoSwitchPatch(base, {}, 'gemini');
  assert.deepStrictEqual(patch, { provider: 'gemini', model: 'gemini-3.5-flash-lite', demoMode: false });
  assert.strictEqual(m.defaultModelFor('openrouter'), 'openrouter/free');
  // current provider already has a key: no switch
  assert.strictEqual(m.autoSwitchPatch({ ...base, demoMode: false }, { openrouter: 'sk-or-x' }, 'gemini'), null);
  // same provider: only leave demo, keep chosen model
  assert.deepStrictEqual(m.autoSwitchPatch(base, {}, 'openrouter'), { demoMode: false });
});
check('free model cost label', () => {
  assert.strictEqual(m.isFreeModel('openrouter', 'openrouter/free'), true);
  assert.strictEqual(m.estimateCostEur('openrouter', 'openrouter/free', 100000), 0);
  assert.strictEqual(m.formatCost(0, 'USD'), '$0.0000 (free)');
  assert.strictEqual(m.formatCost(0, 'EUR'), '€0.0000 (free)');
});
check('attachment kind + size', () => {
  assert.strictEqual(m.attachmentKind({ name: 'a.png', type: 'image/png' }), 'image');
  assert.strictEqual(m.attachmentKind({ name: 'a.mp3', type: 'audio/mpeg' }), 'audio');
  assert.strictEqual(m.attachmentKind({ name: 'a.mp4', type: 'video/mp4' }), 'video');
  assert.strictEqual(m.attachmentKind({ name: 'a.docx', type: '' }), 'document');
  assert.strictEqual(m.attachmentKind({ name: 'a.py', type: '' }), 'document');
  assert.strictEqual(m.formatBytes(1536), '1.5 KB');
});
check('api key pasted as model id rejected', () => {
  for (const bad of ['sk-or-v1-abc', 'sk-proj-abc', 'AIzaSyExample', 'AQ.Ab8Example', 'gsk_example', 'has space', 'x'.repeat(81)]) {
    assert.strictEqual(m.looksLikeApiKey(bad), true, bad.slice(0, 12));
    assert.strictEqual(m.isValidModelId(bad), false);
  }
  for (const good of ['gemini-3.5-flash-lite', 'openrouter/free', 'meta-llama/llama-3.3-70b-instruct:free', 'gpt-4o-mini', 'claude-sonnet-4-20250514']) {
    assert.strictEqual(m.isValidModelId(good), true, good);
  }
  assert.ok(m.API_KEY_AS_MODEL_MESSAGE.includes('API Key box, not Custom Model ID'));
});
check('stored key-like model resets to provider default', () => {
  assert.strictEqual(m.sanitizeModelId('gemini', 'AQ.Ab8Example'), 'gemini-3.5-flash-lite');
  assert.strictEqual(m.sanitizeModelId('gemini', 'AIzaSyExample'), 'gemini-3.5-flash-lite');
  assert.strictEqual(m.sanitizeModelId('openrouter', 'sk-or-v1-abc'), 'openrouter/free');
  assert.strictEqual(m.sanitizeModelId('openai', 'sk-proj-abc'), 'gpt-4o-mini');
  assert.strictEqual(m.sanitizeModelId('anthropic', 'sk-ant-abc'), 'claude-sonnet-4-20250514');
  assert.strictEqual(m.sanitizeModelId('gemini', 'gemini-3.5-pro'), 'gemini-3.5-pro');
});
check('gemini generateContent url strips prefix + encodes key', () => {
  assert.strictEqual(
    m.geminiGenerateContentUrl('models/gemini-3.5-flash-lite', 'a+b/c='),
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=a%2Bb%2Fc%3D',
  );
  assert.ok(m.geminiGenerateContentUrl('gemini-3.5-flash-lite', 'k').includes(':generateContent?key=k'));
});
check('gemini non-AIza token warning + key trim', () => {
  assert.strictEqual(m.geminiKeyWarning('AQ.Ab8Example'), m.GEMINI_KEY_WARNING);
  assert.ok(m.GEMINI_KEY_WARNING.startsWith('Google Gemini requires a free AI Studio API key starting with AIza'));
  assert.strictEqual(m.geminiKeyWarning('AIzaSyExample'), null);
  assert.strictEqual(m.geminiKeyWarning('  '), null);
  assert.ok(m.geminiGenerateContentUrl('gemini-3.5-flash-lite', '  AIzaExample  ').endsWith('?key=AIzaExample'));
});
check('gemini live discovery filter + strip + best flash', () => {
  const rows = m.parseGeminiModels({ models: [
    { name: 'models/gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash-Lite', inputTokenLimit: 1000000, supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['embedContent'] },
    { name: 'models/imagen-4', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/veo-3', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-tts', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/aqa', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-3.5-pro', displayName: 'Pro', supportedGenerationMethods: ['generateContent', 'countTokens'] },
  ]});
  assert.deepStrictEqual(rows.map((x) => x.id), ['gemini-3.5-flash-lite', 'gemini-3.5-pro']);
  assert.strictEqual(m.GEMINI_DEFAULT_MODEL, 'gemini-3.5-flash-lite');
  assert.strictEqual(m.bestLiveModel('gemini', rows).id, 'gemini-3.5-flash-lite');
  assert.strictEqual(m.bestLiveModel('gemini', [{ id: 'gemini-3.5-pro', label: 'P' }, { id: 'gemini-3.5-flash', label: 'F' }]).id, 'gemini-3.5-flash');
  assert.strictEqual(m.defaultModelFor('gemini'), 'gemini-3.5-flash-lite');
});
check('openai live discovery chat filter', () => {
  const rows = m.parseOpenAiCompatibleModels('openai', { data: [
    { id: 'gpt-4o-mini' }, { id: 'o3-mini' }, { id: 'whisper-1' },
    { id: 'gpt-4o-realtime-preview' }, { id: 'text-embedding-3-small' }, { id: 'dall-e-3' },
  ]});
  assert.deepStrictEqual(rows.map((x) => x.id), ['gpt-4o-mini', 'o3-mini']);
  const groq = m.parseOpenAiCompatibleModels('groq', { data: [{ id: 'llama-3.3-70b-versatile' }, { id: 'whisper-large-v3' }] });
  assert.deepStrictEqual(groq.map((x) => x.id), ['llama-3.3-70b-versatile']);
});
check('retired model 404 detection', () => {
  assert.strictEqual(m.isRetiredModelError(404, 'Model gemini-x is no longer available'), true);
  assert.strictEqual(m.isRetiredModelError(404, 'models/gemini-x not found'), true);
  assert.strictEqual(m.isRetiredModelError(429, 'not found'), false);
  assert.strictEqual(m.isRetiredModelError(404, 'bad request'), false);
});
check('gemini 404/429 auto-retry + next flash model', () => {
  assert.strictEqual(m.shouldGeminiAutoRetry(404), true);
  assert.strictEqual(m.shouldGeminiAutoRetry(429), true);
  assert.strictEqual(m.shouldGeminiAutoRetry(401), false);
  const rows = [
    { id: 'gemini-3.5-flash-lite', label: 'Lite' },
    { id: 'gemini-3.5-flash', label: 'Flash' },
    { id: 'gemini-3.5-pro', label: 'Pro' },
  ];
  assert.strictEqual(m.nextGeminiModel(rows, 'gemini-3.5-flash-lite').id, 'gemini-3.5-flash');
  assert.strictEqual(m.nextGeminiModel(rows, 'gemini-3.5-flash').id, 'gemini-3.5-flash-lite');
  assert.strictEqual(m.nextGeminiModel([{ id: 'gemini-3.5-pro', label: 'P' }], 'gemini-3.5-pro'), null);
});
check('connect modal plain-English key errors', () => {
  assert.ok(m.connectErrorMessage('gemini', 401).includes('rejected'));
  assert.ok(m.connectErrorMessage('openrouter', 403).includes('rejected'));
  assert.ok(m.connectErrorMessage('openai', 0).includes('Could not reach'));
  assert.ok(!m.connectErrorMessage('gemini', 401).includes('AIza'));
});
console.log(`\nALL ${passed} TESTS PASS`);
