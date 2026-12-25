import React, { useState } from 'react';
import { Api } from '../api';
import { Icon, Empty } from '../components';

export default function CollectionsView({ api }: { api: Api }) {
  const { t, tags, collections, docs } = api;
  const [tagName, setTagName] = useState('');
  const [colName, setColName] = useState('');
  const [activeCol, setActiveCol] = useState<string | null>(null);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('collections_title')}</h1>
          <div className="page-sub">وسوم تظهر على المستندات، ومجموعات تجمع مستندات مرتبطة.</div>
        </div>
      </div>

      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />الوسوم</div><span className="pill">{tags.length}</span></div>
          <form className="row" onSubmit={async e => { e.preventDefault(); if (tagName.trim()) { await api.addTag(tagName.trim()); setTagName(''); } }}>
            <input className="input" style={{ flex: 1 }} value={tagName} onChange={e => setTagName(e.target.value)} placeholder="وسم جديد…" />
            <button className="btn sm primary" type="submit"><Icon name="plus" size={12} /></button>
          </form>
          <div className="row" style={{ marginTop: 14 }}>
            {tags.map(tg => {
              const count = docs.filter(d => d.tags.includes(tg.name)).length;
              return (
                <span key={tg.id} className="tag">
                  {tg.name} <span className="faint">({count})</span>
                  <button onClick={() => api.removeTag(tg.id)} aria-label="remove">×</button>
                </span>
              );
            })}
            {!tags.length && <span className="faint small">لا وسوم بعد.</span>}
          </div>
        </div>

        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />المجموعات</div><span className="pill">{collections.length}</span></div>
          <form className="row" onSubmit={async e => { e.preventDefault(); if (colName.trim()) { await api.saveCollection(colName.trim()); setColName(''); } }}>
            <input className="input" style={{ flex: 1 }} value={colName} onChange={e => setColName(e.target.value)} placeholder="مجموعة جديدة…" />
            <button className="btn sm primary" type="submit"><Icon name="plus" size={12} /></button>
          </form>
          <div className="side-list" style={{ marginTop: 14 }}>
            {collections.map(c => (
              <div key={c.id} className="note-chip row" style={{ justifyContent: 'space-between', cursor: 'pointer' }} onClick={() => setActiveCol(activeCol === c.id ? null : c.id)}>
                <span>{c.name} <span className="faint tiny">· {docs.filter(d => d.collectionIds.includes(c.id)).length} مستند</span></span>
                <button className="btn ghost sm" onClick={async e => { e.stopPropagation(); await api.deleteCollection(c.id); }}>×</button>
              </div>
            ))}
            {!collections.length && <span className="faint small">لا مجموعات بعد.</span>}
          </div>
          {activeCol && (
            <div style={{ marginTop: 14 }}>
              <div className="tiny faint" style={{ marginBottom: 6 }}>أضف مستندات لهذه المجموعة</div>
              {docs.map(d => {
                const inCol = d.collectionIds.includes(activeCol);
                return (
                  <div key={d.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px dashed var(--line)' }}>
                    <span className="small">{d.title}</span>
                    <button className={'btn sm' + (inCol ? ' primary' : '')} onClick={() => api.updateDoc(d.id, { collectionIds: inCol ? d.collectionIds.filter(x => x !== activeCol) : [...d.collectionIds, activeCol] })}>
                      {inCol ? 'داخل' : 'إضافة'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-h"><div className="card-title"><span className="dot" />توزيع المستندات على الوسوم</div></div>
        {docs.length ? docs.map(d => (
          <div key={d.id} className="kv"><span>{d.title}</span><span>{d.tags.join(' · ') || '—'}</span></div>
        )) : <Empty icon="collections" title="لا مستندات" />}
      </div>
    </div>
  );
}
