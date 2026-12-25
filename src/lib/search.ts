/* KIRA MIND — in-memory inverted index with BM25 ranking (Arabic-aware normalization) */
import { Chunk, Doc, DocType, normalizeArabic, snippetAround, tokenize } from './core';

export interface SearchHit {
  docId: string;
  docTitle: string;
  docType: DocType;
  chunkId: string;
  page?: number;
  heading?: string;
  score: number;
  snippet: string;
  text: string;
  terms: string[];
}

export interface SearchOptions {
  types?: DocType[];
  tags?: string[];
  projectId?: string;
  docIds?: string[];
  limit?: number;
}

interface Posting { chunkId: string; tf: number }

export class SearchIndex {
  private postings = new Map<string, Posting[]>();
  private chunkMeta = new Map<string, { docId: string; len: number; page?: number; heading?: string; text: string }>();
  private docLen = new Map<string, number>();
  private avgLen = 1;
  private totalLen = 0;
  private docs = new Map<string, Doc>();

  size(): number { return this.chunkMeta.size; }
  docCount(): number { return this.docs.size; }

  setDocs(docs: Doc[]): void {
    this.docs.clear();
    for (const d of docs) this.docs.set(d.id, d);
  }

  addChunks(chunks: Chunk[]): void {
    for (const c of chunks) {
      this.chunkMeta.set(c.id, { docId: c.docId, len: 0, page: c.page, heading: c.heading, text: c.text });
      const toks = tokenize(c.text);
      this.chunkMeta.get(c.id)!.len = toks.length;
      this.totalLen += toks.length;
      const tf = new Map<string, number>();
      for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
      for (const [term, n] of tf) {
        let arr = this.postings.get(term);
        if (!arr) { arr = []; this.postings.set(term, arr); }
        arr.push({ chunkId: c.id, tf: n });
      }
      this.docLen.set(c.docId, (this.docLen.get(c.docId) || 0) + toks.length);
    }
    this.avgLen = this.chunkMeta.size ? this.totalLen / this.chunkMeta.size : 1;
  }

  removeDoc(docId: string): void {
    for (const [id, meta] of this.chunkMeta) {
      if (meta.docId === docId) this.chunkMeta.delete(id);
    }
    for (const [term, arr] of this.postings) {
      const kept = arr.filter(p => this.chunkMeta.has(p.chunkId));
      if (kept.length) this.postings.set(term, kept);
      else this.postings.delete(term);
    }
    this.docLen.delete(docId);
    this.docs.delete(docId);
  }

  search(query: string, opts: SearchOptions = {}): SearchHit[] {
    const terms = tokenize(query);
    if (!terms.length) return [];
    const limit = opts.limit ?? 40;
    const N = Math.max(1, this.chunkMeta.size);
    const k1 = 1.3, b = 0.72;
    const scores = new Map<string, number>();
    const hitTerms = new Map<string, Set<string>>();

    for (const term of terms) {
      const arr = this.postings.get(term);
      if (!arr) continue;
      const df = arr.length;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      for (const p of arr) {
        const meta = this.chunkMeta.get(p.chunkId);
        if (!meta) continue;
        const dl = meta.len || 1;
        const score = idf * ((p.tf * (k1 + 1)) / (p.tf + k1 * (1 - b + b * (dl / this.avgLen))));
        scores.set(p.chunkId, (scores.get(p.chunkId) || 0) + score);
        let set = hitTerms.get(p.chunkId);
        if (!set) { set = new Set(); hitTerms.set(p.chunkId, set); }
        set.add(term);
      }
    }

    const out: SearchHit[] = [];
    for (const [chunkId, base] of scores) {
      const meta = this.chunkMeta.get(chunkId)!;
      const doc = this.docs.get(meta.docId);
      if (!doc) continue;
      if (opts.types?.length && !opts.types.includes(doc.type)) continue;
      if (opts.tags?.length && !opts.tags.every(t => doc.tags.includes(t))) continue;
      if (opts.projectId && doc.projectId !== opts.projectId) continue;
      if (opts.docIds && !opts.docIds.includes(doc.id)) continue;
      const terms4 = Array.from(hitTerms.get(chunkId) || []);
      const coverage = terms4.length / terms.length;
      const titleBoost = tokenize(doc.title).some(t => terms.includes(t)) ? 1.6 : 1;
      const score = base * (0.6 + 0.8 * coverage) * titleBoost;
      const snip = snippetAround(meta.text, terms4);
      out.push({
        docId: doc.id, docTitle: doc.title, docType: doc.type, chunkId,
        page: meta.page, heading: meta.heading, score,
        snippet: snip.text, text: meta.text, terms: terms4,
      });
    }
    out.sort((a, b2) => b2.score - a.score);
    return out.slice(0, limit);
  }

  /** Chunks for one document, used by the reader and by in-document search. */
  chunksOf(docId: string): Chunk[] {
    const out: Chunk[] = [];
    for (const [id, meta] of this.chunkMeta) {
      if (meta.docId === docId) {
        out.push({ id, docId, i: 0, text: meta.text, page: meta.page, heading: meta.heading });
      }
    }
    return out;
  }
}

/** Naive keyword extraction used for the knowledge graph and link suggestions. */
export function extractKeyTerms(text: string, max = 14): { term: string; count: number }[] {
  const toks = tokenize(text);
  const freq = new Map<string, number>();
  for (const t of toks) {
    if (t.length < 3) continue;
    if (/^\d+$/.test(t)) continue;
    freq.set(t, (freq.get(t) || 0) + 1);
  }
  const scored = Array.from(freq.entries())
    .map(([term, count]) => ({ term, count, w: count * Math.min(3, Math.log2(term.length + 1)) }))
    .filter(x => x.count > 1)
    .sort((a, b) => b.w - a.w)
    .slice(0, max);
  return scored.map(({ term, count }) => ({ term, count }));
}

export function normalizeTerm(term: string): string {
  return normalizeArabic(term.toLowerCase()).replace(/\s+/g, ' ').trim();
}
