/* KIRA MIND — retrieval-augmented answers (local extractive engine + optional external model) */
import { Citation, Doc, sentenceSplit, tokenize } from './core';
import { SearchHit, SearchIndex } from './search';

export interface RagResult {
  text: string;
  citations: Citation[];
  kind: 'source' | 'inference' | 'insufficient' | 'external';
  providerNote?: string;
}

export interface ProviderConfig {
  enabled: boolean;
  baseUrl: string;
  model: string;
  apiKey: string;
}

function toCitation(hit: SearchHit, n: number): Citation {
  return {
    n, docId: hit.docId, docTitle: hit.docTitle, page: hit.page,
    chunkId: hit.chunkId, snippet: hit.snippet,
  };
}

/** Pick the sentences from the retrieved chunks that best answer the question. */
function bestSentences(hits: SearchHit[], terms: string[], max = 4): { sentence: string; hit: SearchHit }[] {
  const scored: { sentence: string; hit: SearchHit; score: number }[] = [];
  const seen = new Set<string>();
  for (const hit of hits) {
    const sents = sentenceSplit(hit.snippet.length > 400 ? hit.snippet : hit.snippet);
    for (const s of sents) {
      const toks = tokenize(s);
      if (toks.length < 4) continue;
      const key = s.slice(0, 60);
      if (seen.has(key)) continue;
      let overlap = 0;
      for (const t of terms) if (toks.includes(t)) overlap++;
      const score = overlap * 2 + Math.min(2, s.length / 160) + hit.score * 0.35;
      if (overlap === 0 && s.length < 60) continue;
      seen.add(key);
      scored.push({ sentence: s.trim(), hit, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, max).map(x => ({ sentence: x.sentence, hit: x.hit }));
}

export function answerLocally(index: SearchIndex, question: string, docs: Doc[]): RagResult {
  const q = question.trim();
  const terms = tokenize(q);
  if (!terms.length) {
    return {
      text: 'اكتب سؤالاً يحتوي كلمات واضحة حتى أبحث في مكتبتك.',
      citations: [], kind: 'insufficient',
    };
  }

  const hits = index.search(q, { limit: 10 });
  const strong = hits.filter(h => h.score > 0.35);

  if (!strong.length) {
    return {
      text:
        'لا توجد أدلة كافية في مكتبتك للإجابة على هذا السؤال.\n\n' +
        'لم أجد أي مقطع مطابق في المستندات المفهرسة، ولن أخترع معلومة من خارج مصادرك. ' +
        'جرّب كلمات أخرى، أو استورد مستنداً يتناول الموضوع.',
      citations: [], kind: 'insufficient',
    };
  }

  // compare intent
  const wantsCompare = /(قارن|مقارنه|مقارنة|compare|difference|الفرق بين)/i.test(q);
  const docsInHits = Array.from(new Set(strong.map(h => h.docId))).map(id => docs.find(d => d.id === id)!).filter(Boolean);

  if (wantsCompare && docsInHits.length >= 2) {
    const a = docsInHits[0], b = docsInHits[1];
    const ca = toCitation(strong.find(h => h.docId === a.id)!, 1);
    const cb = toCitation(strong.find(h => h.docId === b.id)!, 2);
    const sa = bestSentences(strong.filter(h => h.docId === a.id), terms, 2);
    const sb = bestSentences(strong.filter(h => h.docId === b.id), terms, 2);
    const fmt = (arr: typeof sa, n: number) => arr.map(x => '• ' + x.sentence + ` [${n}]`).join('\n') || '—';
    return {
      kind: 'source',
      text:
        `### ${a.title} [1]\n${fmt(sa, 1)}\n\n### ${b.title} [2]\n${fmt(sb, 2)}\n\n` +
        `> المقارنة مبنية فقط على المقاطع المسترجعة من المستندين أعلاه، وليست رأياً خارجياً.`,
      citations: [ca, cb],
    };
  }

  // summarise intent (single document focus)
  const wantsSummary = /(لخص|ملخص|تلخيص|summar)/i.test(q);
  const byDoc = new Map<string, SearchHit[]>();
  for (const h of strong) {
    const arr = byDoc.get(h.docId) || [];
    arr.push(h);
    byDoc.set(h.docId, arr);
  }
  const topDocId = Array.from(byDoc.entries()).sort((x, y) => y[1][0].score - x[1][0].score)[0][0];
  const topDoc = docs.find(d => d.id === topDocId)!;

  if (wantsSummary && topDoc) {
    const docHits = (byDoc.get(topDocId) || []).slice(0, 4);
    const citations = docHits.map((h, i) => toCitation(h, i + 1));
    const sentences = bestSentences(docHits, terms.length ? terms : tokenize(topDoc.title), 5);
    const body = sentences.map(s => {
      const n = citations.findIndex(c => c.chunkId === s.hit.chunkId) + 1;
      return '• ' + s.sentence + ` [${n || 1}]`;
    }).join('\n');
    return {
      kind: 'source',
      text: `### ملخص «${topDoc.title}» من مقاطع المستند نفسه\n${body}\n\n` +
        `> التلخيص مقتصر على جمل من المستند (${topDoc.pages > 1 ? topDoc.pages + ' صفحة، ' : ''}${topDoc.words} كلمة).`,
      citations,
    };
  }

  // default: grounded answer
  const picked = bestSentences(strong, terms, 4);
  const citations: Citation[] = [];
  const usedHits: SearchHit[] = [];
  for (const p of picked) {
    if (!usedHits.find(h => h.chunkId === p.hit.chunkId)) usedHits.push(p.hit);
  }
  usedHits.forEach((h, i) => citations.push(toCitation(h, i + 1)));

  const lines = picked.map(p => {
    const n = citations.findIndex(c => c.chunkId === p.hit.chunkId) + 1;
    return '• ' + p.sentence + ` [${n || 1}]`;
  });

  const distinctDocs = new Set(citations.map(c => c.docId)).size;
  let tail = '';
  if (distinctDocs > 1) {
    tail = `\n\n**استنتاج من عدة مصادر:** الجمل أعلاه مأخوذة من ${distinctDocs} مستندات مختلفة، وربطها ببعضها استنتاج منّي وليس نصاً حرفياً في أي منها.`;
  }
  const first = citations[0];
  const pageNote = first?.page ? ` (صفحة ${first.page}${first.page ? '' : ''})` : '';

  return {
    kind: distinctDocs > 1 ? 'inference' : 'source',
    text:
      `### من مصادرك${pageNote}\n${lines.join('\n')}\n\n` +
      `> الإجابة مبنية على ${citations.length} مقطع من مكتبتك. الأرقام بين الأقواس تشير إلى المصادر بالأسفل.` +
      tail,
    citations,
  };
}

export async function answerWithProvider(
  cfg: ProviderConfig,
  question: string,
  hits: SearchHit[],
): Promise<RagResult> {
  const citations = hits.slice(0, 6).map((h, i) => toCitation(h, i + 1));
  const context = hits.slice(0, 6).map((h, i) =>
    `[${i + 1}] ${h.docTitle}${h.page ? ' — صفحة ' + h.page : ''}\n${h.snippet}`,
  ).join('\n\n');

  const base = (cfg.baseUrl || '').replace(/\/+$/, '');
  const url = base.endsWith('/chat/completions') ? base : base + '/chat/completions';

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            'أنت مساعد KIRA MIND. أجب فقط من المقاطع المرقّمة المعطاة. ' +
            'لا تخترع معلومات ولا مصادر. ضع رقم المصدر بين قوسين مربعين بعد كل جملة، مثل [1]. ' +
            'إذا كانت المقاطع لا تكفي فقل صراحة: لا توجد أدلة كافية في المصادر. اكتب بالعربية.',
        },
        { role: 'user', content: `السؤال: ${question}\n\nالمقاطع:\n${context}` },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`المزوّد الخارجي رفض الطلب (${res.status}). ${body.slice(0, 160)}`);
  }
  const data = await res.json();
  const text: string = data?.choices?.[0]?.message?.content ?? '';
  if (!text.trim()) throw new Error('المزوّد الخارجي أعاد إجابة فارغة.');

  return {
    text,
    citations,
    kind: 'external',
    providerNote: `${cfg.model} — ${new URL(url).host}`,
  };
}
