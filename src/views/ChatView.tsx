import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Send, ShieldCheck, ShieldOff, Paperclip, Sparkles, Square, Play, KeyRound,
  Blocks, Eye, FileText, X, Wand2, ChevronDown, FileDown, Table2, Printer, Music, Film, File, Loader2 } from 'lucide-react';
import { useStore, allSkills } from '../store/store';
import { SafeMarkdown, btnPrimary, btnGhost } from '../components/ui';
import { PROVIDERS, geminiKeyWarning, streamChat, streamDemo, estimateTokens, estimateCostEur, toHistory, formatCost, ProviderHttpError, isRetiredModelError, bestLiveModel, verifyApiKey, connectErrorMessage, type MessagePart } from '../core/providers/providers';
import { maskPii, restorePii } from '../core/pii/pii';
import { readDocumentLocally, optimizePrompt, extractStructured, structuredToCsv, structuredToJson, chatToMarkdown, downloadText, attachmentKind, formatBytes, fileToBase64, type AttachmentKind } from '../core/plugins/plugins';
import ModelPicker from '../components/ModelPicker';
import { ModelLogo } from '../components/logos';
import { readModelSystemPrompt } from './ModelsView';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { uid, type ChatMessage, type ProviderId } from '../types';

interface PendingAttachment {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: AttachmentKind;
  /** Extracted text for documents (local parse). */
  text?: string;
  /** Base64 bytes for image / PDF / audio / video parts. */
  data?: string;
  previewUrl?: string;
}

const MAX_MEDIA_BYTES = 20 * 1024 * 1024;

const KEY_LINKS: Partial<Record<ProviderId, { url: string; label: string }>> = {
  openrouter: { url: 'https://openrouter.ai/keys', label: 'Get free key' },
  gemini: { url: 'https://aistudio.google.com/apikey', label: 'Get free key' },
  openai: { url: 'https://platform.openai.com/api-keys', label: 'Get API key' },
  anthropic: { url: 'https://console.anthropic.com/settings/keys', label: 'Get API key' },
  deepseek: { url: 'https://platform.deepseek.com/api_keys', label: 'Get API key' },
  mistral: { url: 'https://console.mistral.ai/api-keys', label: 'Get API key' },
  groq: { url: 'https://console.groq.com/keys', label: 'Get API key' },
};

const KEY_PLACEHOLDERS: Partial<Record<ProviderId, string>> = {
  gemini: 'Paste Google AI Studio key (AIza...)',
  openrouter: 'Paste OpenRouter key (sk-or-...)',
  openai: 'Paste OpenAI key (sk-...)',
  anthropic: 'Paste Anthropic key (sk-ant-...)',
  deepseek: 'Paste DeepSeek key (sk-...)',
  mistral: 'Paste Mistral API key',
  groq: 'Paste Groq key (gsk_...)',
};

function extractArtifact(text: string): string | null {
  const m = text.match(/```(?:html|svg)\n([\s\S]*?)```/);
  return m ? m[1] : null;
}

export default function ChatView() {
  const navigate = useNavigate();
  const s = useStore();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [modelOpen, setModelOpen] = useState(false);
  const [slashOpen, setSlashOpen] = useState(false);
  const [bannerFlash, setBannerFlash] = useState(false);
  const [inlineKey, setInlineKey] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [inlineKeyError, setInlineKeyError] = useState('');
  const bannerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    try {
      const draft = localStorage.getItem('vaultmind-prompt-draft');
      if (draft) { setInput(draft); localStorage.removeItem('vaultmind-prompt-draft'); }
    } catch { /* ignore */ }
  }, []);

  const chat = s.chats.find((c) => c.id === s.activeChatId) ?? null;
  const skill = allSkills(s).find((x) => x.id === s.activeSkillId) ?? null;
  const folder = s.folders.find((f) => f.id === chat?.folderId) ?? null;
  const hasKey = Boolean(s.apiKeys[s.settings.provider]) || s.settings.provider === 'custom';
  const missingKey = !s.settings.demoMode && !hasKey;
  const showOnboarding = missingKey && (chat?.messages.length ?? 0) === 0;
  const selectedModelLabel = (s.discoveredModels[s.settings.provider] ?? [])
    .find((m) => m.id === s.settings.model)?.label
    ?? PROVIDERS[s.settings.provider].models
      .find((m) => m.id === s.settings.model)?.label ?? s.settings.model;

  useEffect(() => { setInlineKey(''); setInlineKeyError(''); }, [s.settings.provider]);

  // Escape closes the model picker dropdown / slash prompt picker.
  useEffect(() => {
    if (!modelOpen && !slashOpen) return;
    const fn = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setModelOpen(false); setSlashOpen(false); }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [modelOpen, slashOpen]);

  async function saveInlineKey() {
    const key = inlineKey.trim();
    if (!key || savingKey) return;
    const provider = s.settings.provider;
    const formatWarning = provider === 'gemini' ? geminiKeyWarning(key) : null;
    if (formatWarning) { setInlineKeyError(formatWarning); return; }
    setSavingKey(true);
    setInlineKeyError('');
    try {
      // Live-verify before saving: a rejected key is never stored and the
      // banner stays with a plain-English error.
      await verifyApiKey(provider, key, s.settings.customBaseUrl);
      await s.setApiKey(provider, key, { discover: 'now', preferredModel: s.settings.model });
      setInlineKey('');
      s.toast(`${PROVIDERS[provider].label} connected — chat live with ${selectedModelLabel}.`);
    } catch (e) {
      setInlineKeyError(connectErrorMessage(provider, e instanceof ProviderHttpError ? e.status : 0));
    } finally {
      setSavingKey(false);
    }
  }

  const systemPrompt = useMemo(
    () => [readModelSystemPrompt(`${s.settings.provider}:${s.settings.model}`) || s.settings.systemPrompt, skill?.instructions, folder?.instructions].filter(Boolean).join('\n\n'),
    [skill, folder, s.settings.systemPrompt, s.settings.provider, s.settings.model],
  );

  async function onFiles(files: FileList | File[]) {
    for (const file of [...files]) {
      const kind = attachmentKind(file);
      try {
        if ((kind === 'audio' || kind === 'video') && file.size > MAX_MEDIA_BYTES) {
          s.toast(`${file.name} is over 20MB — audio/video limit is 20MB per file.`);
          continue;
        }
        if (kind === 'file') {
          s.toast(`${file.name}: unsupported file type.`);
          continue;
        }
        const mime = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');
        const pending: PendingAttachment = { id: uid(), name: file.name, mime, size: file.size, kind };
        if (kind === 'image') {
          pending.data = await fileToBase64(file);
          pending.previewUrl = URL.createObjectURL(file);
        } else if (kind === 'audio' || kind === 'video') {
          pending.data = await fileToBase64(file);
        } else if (mime === 'application/pdf') {
          pending.data = await fileToBase64(file);
          pending.text = await readDocumentLocally(file).catch(() => '');
        } else {
          pending.text = await readDocumentLocally(file);
        }
        setAttachments((prev) => [...prev, pending]);
        s.toast(`Attached ${file.name} — read locally on your device.`);
      } catch (e) {
        s.toast(e instanceof Error ? e.message : 'Could not read that file.');
      }
    }
  }

  function removeAttachment(id: string) {
    setAttachments((prev) => {
      const gone = prev.find((a) => a.id === id);
      if (gone?.previewUrl) URL.revokeObjectURL(gone.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  }

  async function send() {
    const typed = input.trim();
    const raw = typed || (attachments.length ? 'Please analyze the attached file(s).' : '');
    if (!raw || busy) return;
    // Demo Mode OFF + no key for the selected provider: never fake a demo
    // reply. Keep the typed message and let the inline banner guide the user.
    if (missingKey) {
      s.toast('Add an API key to chat live, or turn Demo Mode back on.');
      setBannerFlash(true);
      bannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => setBannerFlash(false), 2400);
      return;
    }
    let chatId = chat?.id;
    if (!chatId) chatId = s.newChat();
    const current = useStore.getState().chats.find((c) => c.id === chatId);
    if (!current) return;

    const provider = s.settings.provider;
    const docTexts = attachments
      .filter((a) => a.kind === 'document' && a.text && (provider !== 'gemini' || a.mime !== 'application/pdf'))
      .map((a) => `\n\n--- Attached document (${a.name}), parsed locally ---\n${a.text}`)
      .join('');
    const mediaNotes = attachments
      .filter((a) => (a.kind === 'audio' || a.kind === 'video') && provider !== 'gemini')
      .map((a) => `\n\n[Attached ${a.kind} file "${a.name}" — the selected ${PROVIDERS[provider].label} model cannot process ${a.kind}; switch to Google Gemini for audio/video.]`)
      .join('');
    const pdfNoText = attachments
      .filter((a) => a.mime === 'application/pdf' && provider !== 'gemini' && !a.text)
      .map((a) => `\n\n[Attached PDF "${a.name}" — no extractable text found locally; Google Gemini can read the PDF directly.]`)
      .join('');
    const fullPrompt = raw + docTexts + mediaNotes + pdfNoText;
    const parts: MessagePart[] = [{ type: 'text', text: '' }]; // text filled after PII masking
    for (const a of attachments) {
      if (!a.data) continue;
      if (a.kind === 'image') parts.push({ type: 'image', mime: a.mime, data: a.data });
      else if (provider === 'gemini' && (a.kind === 'audio' || a.kind === 'video' || a.mime === 'application/pdf')) {
        parts.push({ type: 'file', mime: a.mime, data: a.data, name: a.name });
      }
    }

    let mapping = new Map<string, string>();
    let maskedCount = 0;
    let promptForModel = fullPrompt;
    if (s.plugins.piiShield) {
      const terms = s.settings.customPiiTerms.split(',').map((t) => t.trim()).filter(Boolean);
      const result = maskPii(fullPrompt, terms);
      promptForModel = result.masked;
      mapping = result.mapping;
      maskedCount = result.count;
      s.setLastPii([...mapping.entries()].map(([token, original]) => ({ token, original })));
    }

    const userMsg: ChatMessage = {
      id: uid(), role: 'user', content: raw, createdAt: Date.now(), maskedCount,
      attachments: attachments.map((a) => ({ name: a.name, mime: a.mime, size: a.size, kind: a.kind })),
    };
    const assistantMsg: ChatMessage = {
      id: uid(), role: 'assistant', content: '', createdAt: Date.now(),
      model: s.settings.demoMode ? 'demo' : s.settings.model,
    };
    // Error bubbles never go back to the LLM.
    const history = toHistory(current.messages);
    s.updateChat(chatId, {
      title: current.messages.length === 0 ? raw.slice(0, 48) : current.title,
      messages: [...current.messages, userMsg, assistantMsg],
    });
    setInput('');
    attachments.forEach((a) => { if (a.previewUrl) URL.revokeObjectURL(a.previewUrl); });
    setAttachments([]);
    setBusy(true);

    let acc = '';
    const onToken = (t: string) => {
      acc += t;
      const state = useStore.getState();
      const c = state.chats.find((x) => x.id === chatId);
      if (!c) return;
      state.updateChat(chatId!, {
        messages: c.messages.map((m) =>
          m.id === assistantMsg.id ? { ...m, content: restorePii(acc, mapping) } : m),
      });
    };

    try {
      if (s.settings.demoMode) {
        await streamDemo(promptForModel, systemPrompt, onToken);
      } else {
        abortRef.current = new AbortController();
        await streamChat({
          provider: s.settings.provider,
          model: s.settings.model,
          apiKey: s.apiKeys[s.settings.provider] ?? '',
          customBaseUrl: s.settings.customBaseUrl,
          system: systemPrompt,
          messages: [...history, {
            role: 'user' as const, content: promptForModel,
            parts: parts.map((part) => (part.type === 'text' ? { ...part, text: promptForModel } : part)),
          }],
          temperature: (s.settings.modelParams[`${s.settings.provider}:${s.settings.model}`]?.temperature ?? s.settings.temperature),
          topP: (s.settings.modelParams[`${s.settings.provider}:${s.settings.model}`]?.topP ?? s.settings.topP),
          maxTokens: (s.settings.modelParams[`${s.settings.provider}:${s.settings.model}`]?.maxTokens ?? s.settings.maxTokens),
          onToken,
          autoFallbackFreeRouter: true,
          autoFallbackGemini: true,
          onAutoFallback: (note, switchedModel) => {
            const state = useStore.getState();
            const c = state.chats.find((x) => x.id === chatId);
            if (c) state.updateChat(chatId!, {
              messages: c.messages.map((m) => m.id === assistantMsg.id
                ? { ...m, note, model: switchedModel ?? 'openrouter/free' } : m),
            });
          },
          signal: abortRef.current.signal,
        });
      }
      const tokens = estimateTokens(promptForModel + acc);
      const state = useStore.getState();
      const c = state.chats.find((x) => x.id === chatId);
      if (c) {
        state.updateChat(chatId!, {
          messages: c.messages.map((m) =>
            m.id === assistantMsg.id
              ? { ...m, tokens, costEur: estimateCostEur(s.settings.provider, s.settings.model, tokens) }
              : m),
        });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Request failed.';
      // Retired model (404 "no longer available"): refresh the live list
      // and offer a one-click switch to the latest active model.
      let retiredSwitch: ChatMessage['retiredSwitch'];
      if (!s.settings.demoMode && e instanceof ProviderHttpError
        && isRetiredModelError(e.status, e.message)) {
        const live = await s.refreshLiveModels(s.settings.provider, { silent: true });
        const best = bestLiveModel(s.settings.provider, live);
        if (best && best.id !== s.settings.model) {
          retiredSwitch = { provider: s.settings.provider, model: best.id, label: best.label };
        }
      }
      const state = useStore.getState();
      const c = state.chats.find((x) => x.id === chatId);
      if (c) {
        state.updateChat(chatId!, {
          messages: c.messages.map((m) =>
            m.id === assistantMsg.id
              ? { ...m, isError: true, retiredSwitch, content: (m.content ? m.content + '\n\n' : '') + `**Error:** ${msg}` + (msg.includes('Try another') ? '' : '\n\nCheck your API key in Models → API Keys, or switch on Demo Mode.') }
              : m),
        });
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  function exportMd() {
    if (!chat) return;
    downloadText(`${chat.title.replace(/[^\w-]+/g, '-').slice(0, 40) || 'vaultmind-chat'}.md`,
      chatToMarkdown(chat.title, chat.messages), 'text/markdown');
    s.toast('Chat exported as Markdown.');
  }
  function exportPdf() {
    if (!chat) return;
    const md = chatToMarkdown(chat.title, chat.messages);
    const html = DOMPurify.sanitize(marked.parse(md, { async: false }) as string, {
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
    });
    const w = window.open('', '_blank');
    if (!w) { s.toast('Popup blocked — allow popups to print the PDF.'); return; }
    w.document.write(`<!doctype html><html><head><title>${chat.title.replace(/</g, '&lt;')}</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 24px;color:#111318;line-height:1.6}h1{font-size:22px}h2{font-size:15px;margin-top:28px;border-top:1px solid #E6E8EC;padding-top:16px}pre{background:#F7F8FA;padding:12px;overflow-x:auto;border-radius:8px}code{font-family:ui-monospace,monospace;font-size:13px}table{border-collapse:collapse}th,td{border:1px solid #E6E8EC;padding:6px 10px;text-align:left}@media print{body{margin:0}}</style></head><body>${html}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col px-4">
      {chat && chat.messages.length > 0 && s.plugins.chatExport && (
        <div className="flex items-center gap-1.5 pt-3">
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{chat.title}</span>
          <button onClick={exportMd} className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-sub hover:bg-white dark:hover:bg-elevated">
            <FileDown size={14} strokeWidth={1.75} /> Export .md
          </button>
          <button onClick={exportPdf} className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-sub hover:bg-white dark:hover:bg-elevated">
            <Printer size={14} strokeWidth={1.75} /> PDF
          </button>
        </div>
      )}
      <div className="flex-1 overflow-y-auto py-6">
        {showOnboarding && (
          <div className="rounded-2xl border border-line bg-white p-6 shadow-soft dark:border-white/10 dark:bg-elevated">
            <h1 className="text-xl font-semibold tracking-tight">Your AI workspace. Your keys. Your device.</h1>
            <p className="mt-1 text-sm text-sub dark:text-slate-400">
              VaultMind has no servers and no accounts. Chats, skills and keys live in this browser only.
            </p>
            <ol className="mt-5 space-y-3 text-sm">
              <li className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cobalt font-mono text-xs text-white">1</span>
                Paste a free OpenRouter key (25+ <span className="font-mono">:free</span> models) or any provider key in Models → API Keys.</li>
              <li className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cobalt font-mono text-xs text-white">2</span>
                Pick a niche skill from the Skills Hub — YouTube, design, coding, SEO, freelance &amp; GDPR.</li>
              <li className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cobalt font-mono text-xs text-white">3</span>
                Or click Try Demo Mode and test everything in 5 seconds, no key needed.</li>
            </ol>
            <div className="mt-6 flex flex-wrap gap-2">
              <button className={btnPrimary} onClick={() => { s.setSettings({ demoMode: true }); s.toast('Demo Mode on — send any message.'); }}>
                <Play size={16} strokeWidth={1.75} /> Try Demo Mode
              </button>
              <button className={btnGhost} onClick={() => navigate('/models')}>
                <KeyRound size={16} strokeWidth={1.75} /> Open Models & Keys
              </button>
              <button className={btnGhost} onClick={() => navigate('/plugins')}>
                <Blocks size={16} strokeWidth={1.75} /> Browse Plugins & Skills
              </button>
            </div>
          </div>
        )}

        {chat?.messages.map((m) => {
          const artifact = m.role === 'assistant' && s.plugins.artifacts ? extractArtifact(m.content) : null;
          return (
            <div key={m.id} className={`${s.settings.density === 'compact' ? 'mb-2' : 'mb-5'} ${m.role === 'user' ? 'flex justify-end' : ''}`}>
              <div className={m.role === 'user'
                ? 'max-w-[85%] rounded-2xl rounded-br-md bg-cobalt px-4 py-3 text-white'
                : 'max-w-full rounded-2xl border border-line bg-white px-4 py-3 shadow-soft dark:border-white/10 dark:bg-elevated'}>
                {m.note && (
                  <p className="mb-2 text-[11px] italic text-sub dark:text-slate-500">{m.note}</p>
                )}
                {m.attachments && m.attachments.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {m.attachments.map((a, i) => (
                      <span key={i} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${m.role === 'user' ? 'bg-white/20 text-white' : 'bg-canvas text-sub dark:bg-surface'}`}>
                        {a.kind === 'audio' ? <Music size={12} /> : a.kind === 'video' ? <Film size={12} /> : a.kind === 'document' ? <FileText size={12} /> : <Paperclip size={12} />}
                        <span className="max-w-[160px] truncate">{a.name}</span> · {formatBytes(a.size)}
                      </span>
                    ))}
                  </div>
                )}
                {m.role === 'user'
                  ? <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{m.content}</p>
                  : m.content
                    ? <SafeMarkdown text={m.content} />
                    : <p className="animate-pulse text-sm text-sub dark:text-slate-400">Thinking…</p>}
                {m.retiredSwitch && (
                  <button
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-cobalt px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
                    onClick={() => {
                      s.setSettings({ provider: m.retiredSwitch!.provider, model: m.retiredSwitch!.model, demoMode: false });
                      s.toast(`Switched to ${m.retiredSwitch!.label} — send your message again.`);
                    }}
                  >
                    Model retired — switch to {m.retiredSwitch.label}
                  </button>
                )}
                <div className={`mt-2 flex flex-wrap items-center gap-3 text-[11px] ${m.role === 'user' ? 'text-white/80' : 'text-sub dark:text-slate-500'}`}>
                  {m.maskedCount ? (
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck size={12} strokeWidth={1.75} /> {m.maskedCount} PII item{m.maskedCount > 1 ? 's' : ''} masked locally
                    </span>
                  ) : null}
                  {m.model && <span className="font-mono">{m.model}</span>}
                  {m.tokens ? (
                    <span className="font-mono tabular-nums">
                      ~{m.tokens.toLocaleString()} tokens · {formatCost(m.costEur ?? 0, s.settings.currency)}
                    </span>
                  ) : null}
                  {m.role === 'assistant' && s.plugins.structuredOutput && m.content && (() => {
                    const data = extractStructured(m.content);
                    if (!data) return null;
                    return (
                      <>
                        <button className="inline-flex items-center gap-1 font-medium text-cobalt hover:underline"
                          onClick={() => downloadText('vaultmind-data.csv', structuredToCsv(data), 'text/csv')}>
                          <Table2 size={13} strokeWidth={1.75} /> CSV
                        </button>
                        <button className="inline-flex items-center gap-1 font-medium text-cobalt hover:underline"
                          onClick={() => downloadText('vaultmind-data.json', structuredToJson(data), 'application/json')}>
                          JSON
                        </button>
                      </>
                    );
                  })()}
                  {artifact && (
                    <button
                      className="inline-flex items-center gap-1 font-medium text-cobalt hover:underline"
                      onClick={() => s.setRightPanel({ kind: 'artifact', html: artifact, title: 'Live Artifact' })}
                    >
                      <Eye size={13} strokeWidth={1.75} /> Open artifact
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="pb-4 pt-2">
        {missingKey && (
          <div ref={bannerRef} role="alert" className={`mb-3 rounded-2xl border border-amber-300/70 bg-amber-50 p-4 transition-shadow dark:border-amber-500/30 dark:bg-amber-500/10 ${bannerFlash ? 'ring-2 ring-amber-400 ring-offset-2 dark:ring-offset-surface' : ''}`}>
            <p className="text-xs leading-relaxed font-medium text-amber-900 dark:text-amber-200">
              <KeyRound size={14} strokeWidth={1.75} className="mr-1.5 inline-block align-[-2px]" />
              Connect {PROVIDERS[s.settings.provider].label} to chat with {selectedModelLabel}
              {s.settings.provider === 'openrouter' && (
                <> — free <code className="px-1 py-0.5 rounded bg-white/10 font-mono">:free</code> models, $0, no credit card</>
              )}
            </p>
            <form
              className="mt-2 flex flex-wrap items-center gap-2"
              onSubmit={(e) => { e.preventDefault(); void saveInlineKey(); }}
            >
              <input
                type="password"
                autoComplete="new-password"
                name="vaultmind-inline-api-key"
                aria-label={`${PROVIDERS[s.settings.provider].label} API key`}
                className="min-w-[220px] flex-1 rounded-xl border border-amber-300/80 bg-white px-3 py-2 font-mono text-sm outline-none focus:border-cobalt dark:border-amber-500/40 dark:bg-elevated"
                placeholder={KEY_PLACEHOLDERS[s.settings.provider] ?? `Paste ${PROVIDERS[s.settings.provider].label} API key`}
                value={inlineKey}
                onChange={(e) => { setInlineKey(e.target.value); setInlineKeyError(''); }}
              />
              <button type="submit" className={`${btnPrimary} shrink-0 whitespace-nowrap`} disabled={!inlineKey.trim() || savingKey}>
                {savingKey
                  ? <><Loader2 size={15} strokeWidth={2} className="animate-spin" /> Connecting &amp; loading live models...</>
                  : <><KeyRound size={15} strokeWidth={1.75} /> Save &amp; Chat</>}
              </button>
              {KEY_LINKS[s.settings.provider] && (
                <a className={`${btnGhost} shrink-0 whitespace-nowrap`} href={KEY_LINKS[s.settings.provider]!.url} target="_blank" rel="noopener noreferrer">
                  {KEY_LINKS[s.settings.provider]!.label}
                </a>
              )}
            </form>
            {(inlineKeyError || (s.settings.provider === 'gemini' && geminiKeyWarning(inlineKey))) && (
              <p role="alert" className="mt-2 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                {inlineKeyError || geminiKeyWarning(inlineKey)}
              </p>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <button
                className="shrink-0 whitespace-nowrap px-1 py-1 text-xs font-medium text-cobalt hover:underline"
                onClick={() => navigate('/models?tab=keys')}
              >
                Open API Keys
              </button>
              <button
                className="shrink-0 whitespace-nowrap px-1 py-1 text-xs font-medium text-cobalt hover:underline"
                onClick={() => { s.setSettings({ demoMode: true }); s.toast('Demo Mode on — send any message.'); }}
              >
                Turn Demo Mode back on
              </button>
            </div>
          </div>
        )}
        {skill && (
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-emerald2/10 px-3 py-1 text-xs font-medium text-emerald2">
            <Sparkles size={13} strokeWidth={1.75} /> Skill: {skill.name}
            <button aria-label="Clear skill" onClick={() => s.setActiveSkill(null)}><X size={13} /></button>
          </div>
        )}
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {attachments.map((a) => (
              <span key={a.id} className="inline-flex max-w-full items-center gap-2 rounded-xl border border-line bg-white py-1.5 pl-1.5 pr-2 text-xs dark:border-white/10 dark:bg-elevated">
                {a.kind === 'image' && a.previewUrl
                  ? <img src={a.previewUrl} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                  : a.kind === 'audio'
                    ? <Music size={16} strokeWidth={1.75} className="ml-1 shrink-0 text-cobalt" />
                    : a.kind === 'video'
                      ? <Film size={16} strokeWidth={1.75} className="ml-1 shrink-0 text-cobalt" />
                      : a.kind === 'document'
                        ? <FileText size={16} strokeWidth={1.75} className="ml-1 shrink-0 text-cobalt" />
                        : <File size={16} strokeWidth={1.75} className="ml-1 shrink-0 text-cobalt" />}
                <span className="min-w-0">
                  <span className="block max-w-[180px] truncate font-medium">{a.name}</span>
                  <span className="block text-[11px] text-sub dark:text-slate-500">{formatBytes(a.size)} · {a.kind}</span>
                </span>
                <button aria-label={`Remove ${a.name}`} className="shrink-0 rounded-full p-1 text-sub hover:bg-canvas hover:text-red-600 dark:hover:bg-surface"
                  onClick={() => removeAttachment(a.id)}><X size={14} /></button>
              </span>
            ))}
          </div>
        )}
        {attachments.some((a) => (a.kind === 'audio' || a.kind === 'video')) && s.settings.provider !== 'gemini' && !s.settings.demoMode && (
          <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            Audio/video needs a Google Gemini model — the selected {PROVIDERS[s.settings.provider].label} model cannot process it, so only a note about the file will be sent.
          </p>
        )}
        <div
          className={`relative rounded-2xl border bg-white p-2 shadow-soft dark:bg-elevated ${dragOver ? 'border-cobalt ring-2 ring-cobalt/40' : 'border-line dark:border-white/10'}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); if (e.dataTransfer.files.length) void onFiles(e.dataTransfer.files); }}
        >
          {slashOpen && (
            <div className="absolute bottom-full left-0 z-50 mb-2 max-h-64 w-[min(92vw,420px)] overflow-y-auto rounded-2xl border border-line bg-white p-2 shadow-soft dark:border-white/10 dark:bg-elevated">
              <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-sub">Saved prompts</p>
              {s.prompts.length === 0 && <p className="px-2 py-2 text-sm text-sub">No saved prompts yet — add some in Prompts.</p>}
              {s.prompts.map((pr) => (
                <button key={pr.id} className="block w-full rounded-xl px-2 py-2 text-left hover:bg-canvas dark:hover:bg-surface"
                  onClick={() => { setInput(pr.body); setSlashOpen(false); }}>
                  <span className="block truncate text-sm font-medium">{pr.title}</span>
                  <span className="block truncate text-xs text-sub">{pr.body}</span>
                </button>
              ))}
            </div>
          )}
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => { setInput(e.target.value); setSlashOpen(e.target.value === '/'); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); }
            }}
            onPaste={(e) => {
              const files = [...e.clipboardData.files];
              if (files.length) { e.preventDefault(); void onFiles(files); }
            }}
            rows={3}
            placeholder={s.settings.demoMode ? 'Demo Mode — ask anything, try “build an HTML landing page”…' : 'Message… (Enter to send, Shift+Enter for new line)'}
            className="w-full resize-none bg-transparent px-2 py-1.5 text-[15px] outline-none placeholder:text-sub/70"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1">
            {!s.settings.installedPlugins.includes('piiShield') ? (
              <a href="#/plugins" title="PII Shield off — install in Plugins"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-medium text-sub hover:bg-canvas dark:hover:bg-surface">
                <ShieldOff size={14} strokeWidth={1.75} /> PII Shield off — install in Plugins
              </a>
            ) : (
            <button
              onClick={() => s.setPlugin('piiShield', !s.plugins.piiShield)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-medium ${s.plugins.piiShield ? 'bg-emerald2/10 text-emerald2' : 'text-sub hover:bg-canvas dark:hover:bg-surface'}`}
              title="Auto PII Shield: mask emails, IBANs, cards and client names locally before sending"
            >
              {s.plugins.piiShield ? <ShieldCheck size={14} strokeWidth={1.75} /> : <ShieldOff size={14} strokeWidth={1.75} />}
              PII Shield {s.plugins.piiShield ? 'on' : 'off'}
            </button>
            )}
            {s.plugins.piiShield && s.lastPii.length > 0 && (
              <button onClick={() => s.setRightPanel({ kind: 'pii' })} className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs text-sub hover:bg-canvas dark:hover:bg-surface">
                Inspect masks
              </button>
            )}
            <input ref={fileRef} type="file" multiple
              accept="image/*,audio/*,video/*,.pdf,.txt,.md,.csv,.json,.js,.ts,.py,.html,.css,.docx"
              className="hidden"
              onChange={(e) => { if (e.target.files?.length) void onFiles(e.target.files); e.target.value = ''; }} />
            <button onClick={() => fileRef.current?.click()} title="Attach images, documents, audio or video (or drag & drop / paste)"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs text-sub hover:bg-canvas dark:hover:bg-surface">
              <Paperclip size={14} strokeWidth={1.75} /> <span className="hidden min-[900px]:inline">Attach</span>
              {attachments.length > 0 && <span className="rounded-full bg-cobalt px-1.5 text-[10px] font-semibold text-white">{attachments.length}</span>}
            </button>
            {s.plugins.promptOptimizer && (
              <button
                onClick={() => setInput((v) => (s.settings.optimizerPrompt ? s.settings.optimizerPrompt + '\n\n' : '') + optimizePrompt(v))}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs text-sub hover:bg-canvas dark:hover:bg-surface"
              >
                <Wand2 size={14} strokeWidth={1.75} /> <span className="hidden min-[900px]:inline">Optimize</span>
              </button>
            )}
            <button
              onClick={() => s.setPlugin('structuredOutput', !s.plugins.structuredOutput)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-medium ${s.plugins.structuredOutput ? 'bg-cobalt/10 text-cobalt' : 'text-sub hover:bg-canvas dark:hover:bg-surface'}`}
              title="Structured output: download AI tables/lists as CSV or JSON"
            >
              <Table2 size={14} strokeWidth={1.75} /> <span className="hidden min-[900px]:inline">CSV/JSON {s.plugins.structuredOutput ? 'on' : 'off'}</span>
            </button>
            <div className="relative ml-auto">
              <button
                onClick={() => setModelOpen((v) => !v)}
                className={`inline-flex ${s.rightPanel?.kind === 'artifact' ? 'max-w-[140px]' : 'max-w-[210px]'} shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-canvas px-2.5 py-1.5 font-mono text-[11px] text-sub hover:bg-line/60 dark:bg-surface dark:text-slate-400`}
                title={`${PROVIDERS[s.settings.provider].label} · ${s.settings.demoMode ? 'demo' : s.settings.model}`}
              >
                <ModelLogo provider={s.settings.provider} modelId={s.settings.model} size={18} />
                <span className="truncate">{s.settings.demoMode
                  ? `${(PROVIDERS[s.settings.provider].models.find((m) => m.id === s.settings.model)?.label ?? s.settings.model).replace(/ \(free\)$/, '')} · demo`
                  : `${PROVIDERS[s.settings.provider].label} · ${s.settings.model}`}</span>
                <ChevronDown size={13} strokeWidth={1.75} className="shrink-0" />
              </button>
              {modelOpen && (
                <button aria-label="Close model picker" className="fixed inset-0 z-40 cursor-default" onClick={() => setModelOpen(false)} />
              )}
              {/* Kept mounted (hidden when closed) so clicking an unconnected
                  model can close this dropdown first, then open the connect
                  modal from ModelPicker's portal without losing its state. */}
              <div className={modelOpen
                ? 'absolute bottom-full right-0 z-50 mb-2 w-[min(92vw,420px)] rounded-2xl border border-line bg-white p-4 shadow-soft dark:border-white/10 dark:bg-elevated'
                : 'hidden'}>
                <ModelPicker compact onPick={() => setModelOpen(false)} onCloseList={() => setModelOpen(false)} onFocusInput={() => setTimeout(() => inputRef.current?.focus(), 0)} />
              </div>
            </div>
            {busy ? (
              <button onClick={() => abortRef.current?.abort()} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white" aria-label="Stop">
                <Square size={16} strokeWidth={1.75} />
              </button>
            ) : (
              <button onClick={() => void send()} disabled={!input.trim() && attachments.length === 0} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cobalt text-white disabled:opacity-40" aria-label="Send">
                <Send size={16} strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>
        <p className="mt-2 text-center text-[11px] text-sub dark:text-slate-500">
          100% local-first · keys go only from your browser to your provider · no VaultMind servers
        </p>
      </div>
    </div>
  );
}
