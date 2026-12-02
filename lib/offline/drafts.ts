'use client';

import { openDB } from 'idb';

export interface PackageDraft {
  id: string;
  userId: string;
  condominiumId: string;
  idempotencyKey: string;
  apartmentId: string;
  recipientName: string;
  notes?: string;
  photoDataUrl?: string;
  createdAt: number;
  expiresAt: number;
}

const DB_NAME = 'sonetopac-drafts';
const STORE_NAME = 'drafts';
const DRAFT_TTL_MS = 24 * 3600_000;

async function getDb() {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    },
  });
}

export async function saveDraft(
  draft: Omit<PackageDraft, 'createdAt' | 'expiresAt'>
): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await db.put(STORE_NAME, {
    ...draft,
    createdAt: now,
    expiresAt: now + DRAFT_TTL_MS,
  });
}

export async function listUserDrafts(
  userId: string,
  condominiumId: string
): Promise<PackageDraft[]> {
  const db = await getDb();
  const all = (await db.getAll(STORE_NAME)) as PackageDraft[];
  const now = Date.now();
  const valid: PackageDraft[] = [];
  for (const d of all) {
    if (d.expiresAt <= now) {
      await db.delete(STORE_NAME, d.id);
    } else if (d.userId === userId && d.condominiumId === condominiumId) {
      valid.push(d);
    }
  }
  return valid;
}

export async function clearUserDrafts(userId: string): Promise<void> {
  const db = await getDb();
  const all = (await db.getAll(STORE_NAME)) as PackageDraft[];
  for (const d of all) {
    if (d.userId === userId) {
      await db.delete(STORE_NAME, d.id);
    }
  }
}

export async function deleteDraft(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(STORE_NAME, id);
}
