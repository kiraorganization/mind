/* KIRA MIND — backup, restore and optional encryption (WebCrypto) */
import { Doc, Note, Project, Tag, Collection, Entity, Relation, sha256Hex } from './core';

export interface Bundle {
  format: 'kira-mind-bundle';
  version: number;
  createdAt: number;
  deviceId: string;
  counts: Record<string, number>;
  data: {
    docs: Doc[];
    notes: Note[];
    projects: Project[];
    tags: Tag[];
    collections: Collection[];
    entities: Entity[];
    relations: Relation[];
  };
  checksum: string;
}

export const BUNDLE_VERSION = 1;

export function buildBundle(
  deviceId: string,
  data: Bundle['data'],
): Omit<Bundle, 'checksum'> {
  return {
    format: 'kira-mind-bundle',
    version: BUNDLE_VERSION,
    createdAt: Date.now(),
    deviceId,
    counts: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, (v as any[]).length])),
    data,
  };
}

export async function signBundle(b: Omit<Bundle, 'checksum'>): Promise<Bundle> {
  const payload = JSON.stringify({ ...b, checksum: undefined });
  const checksum = await sha256Hex(payload);
  return { ...b, checksum };
}

export interface VerifyResult { ok: boolean; reason?: string; counts?: Record<string, number> }

export async function verifyBundle(obj: any): Promise<VerifyResult> {
  if (!obj || typeof obj !== 'object') return { ok: false, reason: 'الملف ليس حزمة KIRA MIND صالحة.' };
  if (obj.format !== 'kira-mind-bundle') return { ok: false, reason: 'صيغة الملف غير معروفة (format).' };
  if (obj.version !== BUNDLE_VERSION) return { ok: false, reason: `إصدار الحزمة ${obj.version} غير مدعوم في هذه النسخة.` };
  if (!obj.data || typeof obj.data !== 'object') return { ok: false, reason: 'الحزمة لا تحتوي بيانات.' };
  const payload = JSON.stringify({ ...obj, checksum: undefined });
  const expected = await sha256Hex(payload);
  if (expected !== obj.checksum) {
    return { ok: false, reason: 'فشل التحقق من السلامة: البصمة لا تطابق المحتوى (الملف تالف أو معدّل).' };
  }
  return { ok: true, counts: obj.counts };
}

/* ---------- encryption ---------- */
const enc = new TextEncoder();
const dec = new TextDecoder();

function b64(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}
function unb64(s: string): Uint8Array {
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations = 200000): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export interface EncryptedBlob {
  format: 'kira-mind-encrypted';
  version: number;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
  createdAt: number;
}

export async function encryptBundle(bundle: Bundle, passphrase: string): Promise<EncryptedBlob> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as unknown as BufferSource }, key, enc.encode(JSON.stringify(bundle)));
  return {
    format: 'kira-mind-encrypted', version: 1, kdf: 'PBKDF2-SHA256', iterations: 200000,
    salt: b64(salt.buffer as ArrayBuffer), iv: b64(iv.buffer as ArrayBuffer), ciphertext: b64(ct), createdAt: Date.now(),
  };
}

export async function decryptBundle(blob: EncryptedBlob, passphrase: string): Promise<Bundle> {
  if (blob?.format !== 'kira-mind-encrypted') throw new Error('الملف ليس نسخة مشفّرة من KIRA MIND.');
  const key = await deriveKey(passphrase, unb64(blob.salt), blob.iterations || 200000);
  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) as unknown as BufferSource }, key, unb64(blob.ciphertext) as unknown as BufferSource);
  } catch {
    throw new Error('كلمة المرور غير صحيحة أو الملف تالف.');
  }
  return JSON.parse(dec.decode(plain));
}

/* ---------- restore / merge ---------- */
export interface MergeResult {
  added: number;
  updated: number;
  conflicts: { kind: string; name: string; keptLocal: boolean }[];
}

export function mergeRecords<T extends { id: string; updatedAt?: number }>(
  local: T[], incoming: T[], kind: string,
): { next: T[]; added: number; updated: number; conflicts: MergeResult['conflicts'] } {
  const map = new Map(local.map(r => [r.id, r]));
  let added = 0, updated = 0;
  const conflicts: MergeResult['conflicts'] = [];
  for (const inc of incoming) {
    const cur = map.get(inc.id);
    if (!cur) { map.set(inc.id, inc); added++; continue; }
    const a = cur.updatedAt || 0, b = inc.updatedAt || 0;
    if (b > a) { map.set(inc.id, inc); updated++; }
    else if (b < a) {
      conflicts.push({ kind, name: (inc as any).title || (inc as any).name || inc.id, keptLocal: true });
    } else if (JSON.stringify(cur) !== JSON.stringify(inc)) {
      conflicts.push({ kind, name: (inc as any).title || (inc as any).name || inc.id, keptLocal: true });
    }
  }
  return { next: Array.from(map.values()), added, updated, conflicts };
}

/* ---------- file helpers ---------- */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function bundleToFile(bundle: Bundle | EncryptedBlob, name: string): void {
  const json = JSON.stringify(bundle, null, 2);
  downloadBlob(name, new Blob([json], { type: 'application/json' }));
}
