/* KIRA MIND — core data layer, text engine and utilities */

export type DocType = 'pdf' | 'docx' | 'txt' | 'md' | 'epub' | 'html' | 'csv' | 'xlsx' | 'pptx' | 'image' | 'other';

export interface Chunk { id: string; docId: string; i: number; text: string; page?: number; heading?: string }

export interface Doc {
  id: string; title: string; type: DocType; mime: string; size: number; sha256: string;
  pages: number; text: string; chunkCount: number; words: number;
  tags: string[]; projectId?: string; collectionIds: string[];
  createdAt: number; updatedAt: number; status: 'ready' | 'error'; error?: string;
  review?: boolean; source: 'file' | 'note' | 'demo';
}

export interface Note {
  id: string; title: string; body: string; tags: string[]; docIds: string[]; projectId?: string;
  createdAt: number; updatedAt: number;
}

export interface Project { id: string; name: string; description: string; status: 'active' | 'paused' | 'done'; createdAt: number; updatedAt: number }
export interface Tag { id: string; name: string; color?: string }
export interface Collection { id: string; name: string; description?: string; createdAt: number }

export interface Entity {
  id: string; name: string; norm: string; type: 'concept' | 'person' | 'org' | 'work' | 'place';
  definition?: string; docIds: string[]; noteIds: string[]; auto: boolean; createdAt: number;
}
export interface Relation {
  id: string; from: string; to: string; type: 'related' | 'mentions' | 'part_of' | 'contrast';
  source: 'auto' | 'manual'; docId?: string; createdAt: number;
}
export interface Conversation { id: string; title: string; createdAt: number }
export interface Citation { n: number; docId: string; docTitle: string; page?: number; chunkId: string; snippet: string }
export interface Message {
  id: string; convId: string; role: 'user' | 'assistant'; text: string;
  citations?: Citation[]; kind?: 'source' | 'inference' | 'insufficient' | 'external'; createdAt: number;
}
export interface SyncEvent { id: string; ts: number; kind: string; detail: string; verified: boolean }
export interface AuditEntry { id: string; ts: number; action: string; detail: string }

/* ---------- IndexedDB ---------- */
const DB_NAME = 'kiramind';
const DB_VERSION = 1;
const STORES = [
  'docs', 'files', 'chunks', 'notes', 'projects', 'tags', 'collections',
  'entities', 'relations', 'convs', 'msgs', 'sync', 'audit', 'kv',
] as const;
export type StoreName = typeof STORES[number];

let dbp: Promise<IDBDatabase> | null = null;

export function db(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      for (const s of STORES) {
        if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' });
      }
      const chunks = req.transaction!.objectStore('chunks');
      if (!chunks.indexNames.contains('docId')) chunks.createIndex('docId', 'docId');
      const msgs = req.transaction!.objectStore('msgs');
      if (!msgs.indexNames.contains('convId')) msgs.createIndex('convId', 'convId');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(store: StoreName, mode: IDBTransactionMode = 'readonly'): Promise<IDBObjectStore> {
  return db().then(d => d.transaction(store, mode).objectStore(store));
}

export async function put<T>(store: StoreName, value: T): Promise<T> {
  const s = await tx(store, 'readwrite');
  await new Promise<void>((res, rej) => {
    const r = s.put(value as any);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
  return value;
}

export async function putMany(store: StoreName, values: any[]): Promise<void> {
  if (!values.length) return;
  const d = await db();
  await new Promise<void>((res, rej) => {
    const t = d.transaction(store, 'readwrite');
    const s = t.objectStore(store);
    for (const v of values) s.put(v);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}

export async function get<T>(store: StoreName, id: string): Promise<T | undefined> {
  const s = await tx(store);
  return new Promise((res, rej) => {
    const r = s.get(id);
    r.onsuccess = () => res(r.result as T | undefined);
    r.onerror = () => rej(r.error);
  });
}

export async function getAll<T>(store: StoreName): Promise<T[]> {
  const s = await tx(store);
  return new Promise((res, rej) => {
    const r = s.getAll();
    r.onsuccess = () => res((r.result || []) as T[]);
    r.onerror = () => rej(r.error);
  });
}

export async function byIndex<T>(store: StoreName, index: string, key: any): Promise<T[]> {
  const s = await tx(store);
  return new Promise((res, rej) => {
    const r = s.index(index).getAll(key);
    r.onsuccess = () => res((r.result || []) as T[]);
    r.onerror = () => rej(r.error);
  });
}

export async function del(store: StoreName, id: string): Promise<void> {
  const s = await tx(store, 'readwrite');
  await new Promise<void>((res, rej) => {
    const r = s.delete(id);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

export async function delMany(store: StoreName, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const d = await db();
  await new Promise<void>((res, rej) => {
    const t = d.transaction(store, 'readwrite');
    const s = t.objectStore(store);
    for (const id of ids) s.delete(id);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}

export async function clearStore(store: StoreName): Promise<void> {
  const s = await tx(store, 'readwrite');
  await new Promise<void>((res, rej) => {
    const r = s.clear();
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
}

export async function kvGet<T = any>(key: string, fallback: T): Promise<T> {
  const row = await get<{ id: string; value: T }>('kv', key);
  return row ? row.value : fallback;
}
export async function kvSet(key: string, value: any): Promise<void> {
  await put('kv', { id: key, value });
}

/* ---------- ids / hash ---------- */
export function uid(prefix = ''): string {
  const rnd = crypto.getRandomValues(new Uint8Array(9));
  const s = Array.from(rnd, b => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
  return prefix + s;
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array | string): Promise<string> {
  let buf: ArrayBuffer;
  if (typeof data === 'string') buf = new TextEncoder().encode(data).buffer as ArrayBuffer;
  else if (data instanceof Uint8Array) buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  else buf = data;
  const h = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
}

/* ---------- text engine ---------- */
const AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export function normalizeArabic(s: string): string {
  return s
    .normalize('NFKC')
    .replace(AR_DIACRITICS, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه');
}

export function normWord(w: string): string {
  return normalizeArabic(w.toLowerCase());
}

const STOP_AR = new Set('في من على عن الي إلى الى ان أن إن ما لا هل هو هي هم كان كانت هذا هذه ذلك تلك مع كل بعض غير بين قد لقد ثم او أو و لكن يا اي أي الا إلا عند لدي لدى كما حتى بعد قبل الان الآن اكثر أكثر اقل أقل جدا جداا وهو وهي فيه فيها به بها له لها منها منه ذلك كذلك ايضا أيضا'.split(/\s+/));
const STOP_EN = new Set('the a an and or of to in on for with is are was were be been being that this these those it its as at by from not no but if then than so such can will would should could have has had do does did their there here what which who whom whose how why when where all any each other more most some very just also into over under about'.split(/\s+/));

export function tokenize(s: string): string[] {
  if (!s) return [];
  const raw = normalizeArabic(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const out: string[] = [];
  for (const w of raw) {
    if (w.length < 2) continue;
    if (/^\d+$/.test(w)) { out.push(w); continue; }
    if (STOP_AR.has(w) || STOP_EN.has(w)) continue;
    out.push(w);
  }
  return out;
}

export function words(s: string): number {
  return (s.match(/[\p{L}\p{N}]+/gu) || []).length;
}

export function sentenceSplit(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?؟。\u06D4])\s+(?=[^\s])|(?<=\n)/)
    .map(s => s.trim())
    .filter(s => s.length > 2);
}

export interface ChunkInput { text: string; page?: number; heading?: string }

/** Split text into overlapping-ish chunks around a target size, keeping page markers. */
export function chunkText(text: string, target = 900): ChunkInput[] {
  const pages = text.split('\u000c');
  const out: ChunkInput[] = [];
  pages.forEach((pageText, pi) => {
    const pageNo = pages.length > 1 ? pi + 1 : undefined;
    const rawParas = pageText.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
    const paras: string[] = [];
    for (const para of rawParas) {
      if (para.length <= target * 1.4) { paras.push(para); continue; }
      // long block (common in PDFs with single line breaks): pack whole sentences instead
      const sents = para.replace(/\n/g, ' ').split(/(?<=[.!?؟])\s+/).map(x => x.trim()).filter(Boolean);
      let acc = '';
      for (const s of sents) {
        if (acc.length + s.length > target && acc) { paras.push(acc); acc = ''; }
        acc += (acc ? ' ' : '') + s;
      }
      if (acc) paras.push(acc);
    }
    let buf = '';
    let heading: string | undefined;
    for (const p of paras) {
      const isHeading = p.length < 90 && !/[.؟!]$/.test(p) && p.split(/\s+/).length < 12;
      if (isHeading) heading = p.replace(/^#+\s*/, '');
      if (buf.length + p.length > target && buf.length > 0) {
        out.push({ text: buf.trim(), page: pageNo, heading });
        buf = '';
      }
      buf += (buf ? '\n\n' : '') + p;
    }
    if (buf.trim()) out.push({ text: buf.trim(), page: pageNo, heading });
  });
  return out.length ? out : [{ text: text.slice(0, target), page: 1 }];
}

export function snippetAround(text: string, terms: string[], len = 190): { text: string; matched: boolean } {
  if (!text) return { text: '', matched: false };
  const norm = normalizeArabic(text).toLowerCase();
  let best = -1;
  for (const t of terms) {
    const i = norm.indexOf(t);
    if (i >= 0 && (best < 0 || i < best)) best = i;
  }
  if (best < 0) return { text: text.slice(0, len).replace(/\s+/g, ' '), matched: false };
  const start = Math.max(0, best - 60);
  const piece = text.slice(start, start + len).replace(/\s+/g, ' ');
  return { text: (start > 0 ? '… ' : '') + piece + (start + len < text.length ? ' …' : ''), matched: true };
}

export function fmtBytes(n: number): string {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB';
  return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

export function fmtDate(ts: number, lang: 'ar' | 'en' = 'ar'): string {
  const d = new Date(ts);
  try {
    return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch { return d.toISOString().slice(0, 10); }
}

export function fmtTime(ts: number, lang: 'ar' | 'en' = 'ar'): string {
  const d = new Date(ts);
  try {
    return d.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return d.toISOString().slice(0, 16).replace('T', ' '); }
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

export function highlight(text: string, terms: string[]): string {
  let html = escapeHtml(text);
  for (const t of terms.slice(0, 8)) {
    if (t.length < 2) continue;
    try {
      const re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      html = html.replace(re, '<mark>$1</mark>');
    } catch { /* ignore */ }
  }
  return html;
}

export function detectLang(text: string): 'ar' | 'en' | 'mixed' {
  const ar = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const en = (text.match(/[A-Za-z]/g) || []).length;
  if (ar > en * 1.4) return 'ar';
  if (en > ar * 1.4) return 'en';
  return 'mixed';
}

export function clamp(n: number, a: number, b: number): number { return Math.max(a, Math.min(b, n)); }

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}
