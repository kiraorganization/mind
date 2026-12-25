/* KIRA MIND — knowledge graph: entity extraction, relations, duplicate detection, force layout */
import { Doc, Entity, Note, Relation, levenshtein, normWord, uid } from './core';
import { extractKeyTerms, normalizeTerm } from './search';

export interface GraphNode {
  id: string; label: string; kind: 'entity' | 'doc' | 'note'; type?: string;
  x: number; y: number; vx: number; vy: number; r: number; deg: number;
}
export interface GraphEdge { id: string; from: string; to: string; kind: string; source: 'auto' | 'manual' }

export interface ExtractionResult {
  entities: Entity[];
  relations: Relation[];
  links: { entityId: string; docId?: string }[];
}

/** Pull concepts out of one document and connect them. */
export function extractFromDoc(doc: Doc, chunks: string[], existing: Entity[]): ExtractionResult {
  const terms = extractKeyTerms(chunks.join('\n'), 12);
  const entities: Entity[] = [];
  const relations: Relation[] = [];
  const links: { entityId: string; docId?: string }[] = [];
  const byNorm = new Map(existing.map(e => [e.norm, e]));

  for (const { term } of terms) {
    const norm = normalizeTerm(term);
    if (!norm || norm.length < 3) continue;
    let ent = byNorm.get(norm);
    if (!ent) {
      ent = {
        id: uid('ent_'), name: term, norm, type: 'concept', definition: '',
        docIds: [], noteIds: [], auto: true, createdAt: Date.now(),
      };
      byNorm.set(norm, ent);
      entities.push(ent);
    } else if (!ent.docIds.includes(doc.id)) {
      // existing entity gains the document link (caller persists)
    }
    links.push({ entityId: ent.id, docId: doc.id });
  }

  // co-occurrence relations between the strongest terms
  const top = entities.slice(0, 7);
  for (let i = 0; i < top.length; i++) {
    for (let j = i + 1; j < Math.min(top.length, i + 4); j++) {
      relations.push({
        id: uid('rel_'), from: top[i].id, to: top[j].id, type: 'related',
        source: 'auto', docId: doc.id, createdAt: Date.now(),
      });
    }
  }
  return { entities, relations, links };
}

export function buildGraph(docs: Doc[], notes: Note[], entities: Entity[], relations: Relation[], focusDocIds?: string[]): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const W = 900, H = 560;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  const docIds = new Set(docs.map(d => d.id));
  const noteIds = new Set(notes.map(n => n.id));
  const linked = new Set<string>();

  for (const r of relations) {
    if (docIds.has(r.from) || noteIds.has(r.from)) linked.add(r.from);
  }
  for (const e of entities) {
    if (e.docIds.length) e.docIds.forEach(d => linked.add(d));
  }

  for (const e of entities) {
    nodes.push({
      id: e.id, label: e.name, kind: 'entity', type: e.type,
      x: W / 2 + (rnd() - 0.5) * 520, y: H / 2 + (rnd() - 0.5) * 340,
      vx: 0, vy: 0, r: 7, deg: 0,
    });
  }
  for (const d of docs) {
    if (!linked.has(d.id) && !focusDocIds) continue;
    nodes.push({
      id: d.id, label: d.title, kind: 'doc',
      x: W / 2 + (rnd() - 0.5) * 560, y: H / 2 + (rnd() - 0.5) * 360,
      vx: 0, vy: 0, r: 9, deg: 0,
    });
  }
  for (const n of notes) {
    if (!linked.has(n.id)) continue;
    nodes.push({
      id: n.id, label: n.title, kind: 'note',
      x: W / 2 + (rnd() - 0.5) * 560, y: H / 2 + (rnd() - 0.5) * 360,
      vx: 0, vy: 0, r: 7, deg: 0,
    });
  }

  const nodeIds = new Set(nodes.map(n => n.id));
  for (const r of relations) {
    if (!nodeIds.has(r.from) || !nodeIds.has(r.to)) continue;
    if (edges.some(e => (e.from === r.from && e.to === r.to) || (e.from === r.to && e.to === r.from))) continue;
    edges.push({ id: r.id, from: r.from, to: r.to, kind: r.type, source: r.source });
  }
  // entity → document links
  for (const e of entities) {
    for (const dId of e.docIds) {
      if (!nodeIds.has(e.id) || !nodeIds.has(dId)) continue;
      if (edges.some(x => (x.from === e.id && x.to === dId) || (x.from === dId && x.to === e.id))) continue;
      edges.push({ id: uid('rel_'), from: e.id, to: dId, kind: 'mentions', source: 'auto' });
    }
  }

  const deg = new Map<string, number>();
  for (const e of edges) {
    deg.set(e.from, (deg.get(e.from) || 0) + 1);
    deg.set(e.to, (deg.get(e.to) || 0) + 1);
  }
  for (const n of nodes) {
    n.deg = deg.get(n.id) || 0;
    n.r = n.kind === 'doc' ? 9 + Math.min(6, n.deg) : 5 + Math.min(8, n.deg * 1.4);
  }
  return { nodes, edges };
}

/** One force-simulation step (repulsion + springs + gravity). */
export function stepLayout(nodes: GraphNode[], edges: GraphEdge[], W: number, H: number): void {
  const idx = new Map(nodes.map(n => [n.id, n]));
  const REP = 5200, SPRING = 0.012, DAMP = 0.82, GRAV = 0.0022;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      let dx = a.x - b.x, dy = a.y - b.y;
      let d2 = dx * dx + dy * dy;
      if (d2 < 1) { dx = (Math.random() - 0.5); dy = (Math.random() - 0.5); d2 = 1; }
      const d = Math.sqrt(d2);
      const f = REP / d2;
      const fx = (dx / d) * f, fy = (dy / d) * f;
      a.vx += fx; a.vy += fy; b.vx -= fx; b.vy -= fy;
    }
  }
  for (const e of edges) {
    const a = idx.get(e.from), b = idx.get(e.to);
    if (!a || !b) continue;
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const target = 110;
    const f = (d - target) * SPRING;
    const fx = (dx / d) * f, fy = (dy / d) * f;
    a.vx += fx; a.vy += fy; b.vx -= fx; b.vy -= fy;
  }
  for (const n of nodes) {
    n.vx += (W / 2 - n.x) * GRAV;
    n.vy += (H / 2 - n.y) * GRAV;
    n.vx *= DAMP; n.vy *= DAMP;
    n.x += Math.max(-14, Math.min(14, n.vx));
    n.y += Math.max(-14, Math.min(14, n.vy));
    n.x = Math.max(30, Math.min(W - 30, n.x));
    n.y = Math.max(30, Math.min(H - 30, n.y));
  }
}

/** Candidate duplicates: same normalized name, or one edit away. */
export function findDuplicates(entities: Entity[]): { a: Entity; b: Entity; reason: string }[] {
  const out: { a: Entity; b: Entity; reason: string }[] = [];
  for (let i = 0; i < entities.length; i++) {
    for (let j = i + 1; j < entities.length; j++) {
      const a = entities[i], b = entities[j];
      if (a.norm === b.norm) {
        out.push({ a, b, reason: 'same' });
      } else if (Math.abs(a.norm.length - b.norm.length) <= 2 && levenshtein(a.norm, b.norm) <= 1 && a.norm.length > 3) {
        out.push({ a, b, reason: 'near' });
      }
    }
  }
  return out.slice(0, 25);
}

export function mergeEntities(keep: Entity, drop: Entity, relations: Relation[]): { entity: Entity; relations: Relation[]; dropId: string } {
  const merged: Entity = {
    ...keep,
    docIds: Array.from(new Set([...keep.docIds, ...drop.docIds])),
    noteIds: Array.from(new Set([...keep.noteIds, ...drop.noteIds])),
    definition: keep.definition || drop.definition || '',
  };
  const rewired = relations.map(r => {
    if (r.from === drop.id) return { ...r, from: keep.id };
    if (r.to === drop.id) return { ...r, to: keep.id };
    return r;
  });
  const seen = new Set<string>();
  const dedup = rewired.filter(r => {
    const key = [r.from, r.to].sort().join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { entity: merged, relations: dedup, dropId: drop.id };
}

export function suggestLinks(doc: Doc, allDocs: Doc[], entities: Entity[]): { docId: string; docTitle: string; reason: string }[] {
  const mine = new Set(entities.filter(e => e.docIds.includes(doc.id)).map(e => e.norm));
  if (!mine.size) return [];
  const out: { docId: string; docTitle: string; reason: string; n: number }[] = [];
  for (const other of allDocs) {
    if (other.id === doc.id) continue;
    const theirs = entities.filter(e => e.docIds.includes(other.id)).map(e => e.norm);
    const shared = theirs.filter(t => mine.has(t));
    if (shared.length) out.push({ docId: other.id, docTitle: other.title, reason: shared.slice(0, 3).join(' · '), n: shared.length });
  }
  return out.sort((a, b) => b.n - a.n).slice(0, 4);
}

export function entityNorm(name: string): string { return normWord(name).replace(/\s+/g, ' ').trim(); }
