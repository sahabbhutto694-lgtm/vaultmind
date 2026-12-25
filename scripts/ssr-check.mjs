import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', { url: 'http://localhost/vaultmind/' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.localStorage = dom.window.localStorage;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Node = dom.window.Node;
globalThis.matchMedia = dom.window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
dom.window.matchMedia = globalThis.matchMedia;

const out = join(mkdtempSync(join(tmpdir(), 'vm-ssr-')), 'bundle.mjs');
await build({
  stdin: {
    contents: `
      import React from 'react';
      import { renderToString } from 'react-dom/server';
      import App from './src/App.tsx';
      export const html = renderToString(React.createElement(App));
    `,
    resolveDir: process.cwd(), loader: 'tsx',
  },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent',
  loader: { '.css': 'empty' },
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
});
const { html } = await import(out);
const checks = {
  'app shell': html.includes('VaultMind'),
  'onboarding demo': html.includes('Try Demo Mode'),
  'pii shield toggle': html.includes('PII Shield'),
  'sidebar nav': html.includes('Models') && html.includes('Plugins') && html.includes('Settings'),
  'privacy badge': html.includes('100% Local'),
  'pro pill': html.includes('Pro €29'),
  'share button': html.includes('Share'),
  'model pill truncate': html.includes('max-w-[210px]'),
  'attach always-on': html.includes('Attach'),
  'sidebar scroll container': html.includes('vm-scroll min-h-0 flex-1 overflow-y-auto'),
};
for (const [k, v] of Object.entries(checks)) console.log(k + ':', v);
if (Object.values(checks).some((v) => !v)) process.exit(1);
console.log('SSR MOUNT CHECK PASS, html bytes:', html.length);
