import { useRef, useState } from 'react';
import { KeyRound, Lock, LockOpen, Download, Upload, Trash2, ShieldCheck } from 'lucide-react';
import { useStore } from '../store/store';
import { btnPrimary, btnGhost, inputCls, labelCls } from '../components/ui';
import { PROVIDERS } from '../core/providers/providers';
import type { ProviderId } from '../types';

export default function SettingsVaultView() {
  const s = useStore();
  const [passphrase, setPassphrase] = useState('');
  const [backupPass, setBackupPass] = useState('');
  const importRef = useRef<HTMLInputElement>(null);

  async function downloadBackup() {
    const text = await s.exportBackup(backupPass || undefined);
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `vaultmind-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    s.toast(backupPass ? 'Encrypted backup downloaded.' : 'Backup downloaded (keys never included in plain text).');
  }

  async function importBackup(file: File) {
    try {
      await s.importBackup(await file.text(), backupPass || undefined);
      s.toast('Backup restored locally.');
    } catch (e) {
      s.toast(e instanceof Error ? e.message : 'Import failed.');
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
        <KeyRound size={20} strokeWidth={1.75} className="text-cobalt" /> API Vault &amp; Settings
      </h1>
      <p className="mt-1 text-sm text-sub dark:text-slate-400">
        Bring your own key. Keys are stored only in this browser and sent only to the provider you choose —
        never to VaultMind, because VaultMind has no server.
      </p>

      <section className="mt-6 rounded-2xl border border-line bg-white p-5 shadow-soft dark:border-white/10 dark:bg-elevated">
        <h2 className="font-medium tracking-tight">Provider &amp; model</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Provider</label>
            <select className={inputCls} value={s.settings.provider}
              onChange={(e) => {
                const provider = e.target.value as ProviderId;
                s.setSettings({ provider, model: PROVIDERS[provider].models[0].id });
              }}>
              {(Object.keys(PROVIDERS) as ProviderId[]).map((p) => (
                <option key={p} value={p}>{PROVIDERS[p].label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Model</label>
            <select className={inputCls} value={s.settings.model}
              onChange={(e) => s.setSettings({ model: e.target.value })}>
              {PROVIDERS[s.settings.provider].models.map((m) => (
                <option key={m.id} value={m.id}>{m.label}{m.free ? ' — $0' : ''}</option>
              ))}
            </select>
          </div>
        </div>
        {s.settings.provider === 'custom' && (
          <div className="mt-3">
            <label className={labelCls}>Custom base URL (OpenAI-compatible / Ollama)</label>
            <input className={inputCls} value={s.settings.customBaseUrl}
              onChange={(e) => s.setSettings({ customBaseUrl: e.target.value })}
              placeholder="http://localhost:11434/v1" />
          </div>
        )}
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={s.settings.demoMode}
            onChange={(e) => s.setSettings({ demoMode: e.target.checked })} />
          Demo Mode (simulated replies, no key, no network)
        </label>
        <div className="mt-3">
          <label className={labelCls}>Cost display currency</label>
          <select className={inputCls} value={s.settings.currency}
            onChange={(e) => s.setSettings({ currency: e.target.value as 'EUR' | 'USD' })}>
            <option value="EUR">€ EUR</option>
            <option value="USD">$ USD</option>
          </select>
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-line bg-white p-5 shadow-soft dark:border-white/10 dark:bg-elevated">
        <h2 className="flex items-center gap-2 font-medium tracking-tight">
          <ShieldCheck size={17} strokeWidth={1.75} className="text-emerald2" /> API keys
        </h2>
        {s.vaultLocked && (
          <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            Vault is locked. Enter your passphrase below to unlock your encrypted keys for this session.
          </div>
        )}
        <div className="mt-3 space-y-3">
          {(Object.keys(PROVIDERS) as ProviderId[]).map((p) => (
            <div key={p}>
              <label className={labelCls}>{PROVIDERS[p].label} key</label>
              <input type="password" autoComplete="off" className={`${inputCls} font-mono`}
                placeholder={PROVIDERS[p].keyHint}
                value={s.apiKeys[p] ?? ''}
                onChange={(e) => void s.setApiKey(p, e.target.value)} />
            </div>
          ))}
        </div>
        {!s.encryptedKeys && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">
            No vault passphrase set: keys are stored in this browser's IndexedDB in plain form.
            Set a passphrase below to encrypt them with AES-256-GCM.
          </p>
        )}
        <div className="mt-4 border-t border-line pt-4 dark:border-white/10">
          <label className={labelCls}>Vault passphrase (AES-256-GCM + PBKDF2, 250k iterations)</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input type="password" autoComplete="new-password" className={inputCls} value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)} placeholder="Passphrase" />
            {s.vaultLocked ? (
              <button className={btnPrimary} disabled={!passphrase} onClick={async () => {
                const ok = await s.unlockVault(passphrase);
                s.toast(ok ? 'Vault unlocked for this session.' : 'Wrong passphrase.');
                if (ok) setPassphrase('');
              }}><LockOpen size={15} strokeWidth={1.75} /> Unlock</button>
            ) : (
              <button className={btnPrimary} disabled={passphrase.length < 8} onClick={async () => {
                await s.setVaultPassphrase(passphrase);
                setPassphrase('');
                s.toast('Keys encrypted with your passphrase.');
              }}><Lock size={15} strokeWidth={1.75} /> Encrypt keys</button>
            )}
            {s.encryptedKeys && !s.vaultLocked && (
              <button className={btnGhost} onClick={() => { s.lockVault(); s.toast('Vault locked.'); }}>
                <Lock size={15} strokeWidth={1.75} /> Lock now
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-sub dark:text-slate-500">
            Minimum 8 characters. If you forget the passphrase, encrypted keys cannot be recovered — that is the point.
          </p>
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-line bg-white p-5 shadow-soft dark:border-white/10 dark:bg-elevated">
        <h2 className="font-medium tracking-tight">Backup &amp; restore</h2>
        <p className="mt-1 text-sm text-sub dark:text-slate-400">
          Export chats, folders, skills and prompts as JSON. Plain API keys are never exported;
          set a backup passphrase to encrypt the whole file.
        </p>
        <div className="mt-3">
          <label className={labelCls}>Backup passphrase (optional, encrypts export)</label>
          <input type="password" className={inputCls} value={backupPass}
            onChange={(e) => setBackupPass(e.target.value)} placeholder="Leave empty for plain JSON" />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={btnGhost} onClick={() => void downloadBackup()}>
            <Download size={15} strokeWidth={1.75} /> Export backup
          </button>
          <input ref={importRef} type="file" accept=".json" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void importBackup(f); e.target.value = ''; }} />
          <button className={btnGhost} onClick={() => importRef.current?.click()}>
            <Upload size={15} strokeWidth={1.75} /> Import backup
          </button>
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-red-200 bg-white p-5 shadow-soft dark:border-red-500/20 dark:bg-elevated">
        <h2 className="font-medium tracking-tight text-red-600">Danger zone</h2>
        <p className="mt-1 text-sm text-sub dark:text-slate-400">Delete every chat, skill, prompt and key stored in this browser.</p>
        <button className="mt-3 inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-medium text-white"
          onClick={async () => { await s.clearAll(); s.toast('All local VaultMind data deleted.'); }}>
          <Trash2 size={15} strokeWidth={1.75} /> Delete all local data
        </button>
      </section>
    </div>
  );
}
