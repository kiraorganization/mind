import React, { useMemo, useState } from 'react';
import { Api } from '../api';
import { Icon, Empty } from '../components';
import { highlight, tokenize } from '../lib/core';

export default function SearchView({ api, query, setQuery }: { api: Api; query: string; setQuery: (v: string) => void }) {
  const { t, index, docs, lang } = api;
  const [tag, setTag] = useState('');
  const [type, setType] = useState<string>('all');

  const hits = useMemo(() => {
    if (!query.trim()) return [];
    return index.search(query, {
      limit: 40,
      tags: tag ? [tag] : undefined,
      types: type === 'all' ? undefined : [type as any],
    });
  }, [query, index, tag, type, docs.length]);

  const terms = useMemo(() => tokenize(query), [query]);
  const docCount = new Set(hits.map(h => h.docId)).size;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('search_title')}</h1>
          <div className="page-sub">{t('search_sub')}</div>
        </div>
      </div>

      <div className="card flat" style={{ padding: 14, marginBottom: 16 }}>
        <div className="searchbox" style={{ maxWidth: '100%', padding: '11px 14px' }}>
          <Icon name="search" size={16} style={{ color: 'var(--accent-2)' }} />
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="مثال: التيار المتردد، RAG، خطة المشروع…"
            aria-label="search"
          />
          {query && <button className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => setQuery('')} aria-label="clear"><Icon name="close" size={11} /></button>}
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <select className="select" style={{ width: 150 }} value={type} onChange={e => setType(e.target.value)}>
            <option value="all">كل الأنواع</option>
            {['pdf', 'docx', 'md', 'txt', 'epub', 'html', 'csv', 'xlsx', 'pptx', 'image'].map(x => <option key={x} value={x}>{x.toUpperCase()}</option>)}
          </select>
          <select className="select" style={{ width: 150 }} value={tag} onChange={e => setTag(e.target.value)}>
            <option value="">كل الوسوم</option>
            {api.tags.map(tg => <option key={tg.id} value={tg.name}>{tg.name}</option>)}
          </select>
          {query && <span className="pill accent">{hits.length} مقطع في {docCount} مستند</span>}
        </div>
      </div>

      {!query.trim() ? (
        <Empty icon="search" title="اكتب كلمة للبحث" sub="البحث يشمل كل مستنداتك، ويُظهر المقطع والصفحة التي وردت فيها الكلمة." />
      ) : hits.length ? (
        <div className="grid" style={{ gap: 10 }}>
          {hits.map(h => (
            <div key={h.chunkId} className="card" style={{ padding: 14, cursor: 'pointer' }} onClick={() => api.openDoc(h.docId)}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <div className="row" style={{ gap: 8 }}>
                  <span className="doc-ico" style={{ width: 28, height: 28, fontSize: 9 }}>{h.docType.toUpperCase().slice(0, 4)}</span>
                  <strong style={{ fontSize: 13.5 }}>{h.docTitle}</strong>
                  {h.page && <span className="pill">صفحة {h.page}</span>}
                  {h.heading && <span className="pill">{h.heading.slice(0, 24)}</span>}
                </div>
                <span className="pill accent">{(h.score).toFixed(2)}</span>
              </div>
              <div
                className="small"
                style={{ lineHeight: 1.9, color: 'var(--text-dim)' }}
                dangerouslySetInnerHTML={{ __html: highlight(h.snippet, terms) }}
              />
            </div>
          ))}
        </div>
      ) : (
        <Empty icon="search" title={t('no_results')} sub="جرّب كلمة أقصر أو بدون وسوم/نوع محدد." />
      )}
    </div>
  );
}
