import type { Chat, Folder } from '../../types';
import { maskPii } from '../pii/pii';

export interface SnapshotPayload {
  app: 'vaultmind-snapshot';
  version: 1;
  exportedAt: string;
  piiStripped: boolean;
  folder: Folder | null;
  chats: Chat[];
}

/** Build a shareable snapshot. API keys/settings are never included. */
export function buildSnapshot(chats: Chat[], folder: Folder | null, stripPii: boolean, customTerms: string[] = []): SnapshotPayload {
  const clean = (text: string) => (stripPii ? maskPii(text, customTerms).masked : text);
  return {
    app: 'vaultmind-snapshot',
    version: 1,
    exportedAt: new Date().toISOString(),
    piiStripped: stripPii,
    folder: folder ? { ...folder, instructions: clean(folder.instructions) } : null,
    chats: chats.map((c) => ({
      ...c,
      title: clean(c.title),
      messages: c.messages.map((m) => ({ ...m, content: clean(m.content), maskedCount: undefined })),
    })),
  };
}

export function parseSnapshot(data: unknown): SnapshotPayload {
  const p = data as Partial<SnapshotPayload>;
  if (!p || p.app !== 'vaultmind-snapshot' || !Array.isArray(p.chats)) {
    throw new Error('Not a VaultMind snapshot payload.');
  }
  return p as SnapshotPayload;
}
