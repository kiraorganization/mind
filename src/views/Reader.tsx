import React, { useMemo, useRef, useState } from 'react';
import { Api } from '../api';
import { Icon, Empty } from '../components';
import { fmtBytes, fmtTime, highlight, tokenize } from '../lib/core';

export default function Reader({ api }: { api: Api }) {
  const { t, currentDoc, docs, entities, notes, projects, tags, lang } = api;
  const [q, setQ] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const paperRef = useRef<HTMLDivElement>(null);

  const chunks = useMemo(() => (currentDoc ? api.chunksOf(currentDoc.id) : []), [currentDoc, api]);
  const terms = useMemo(() => tokenize(q), [q]);
  const docEntities = useMemo(
    () => (currentDoc ? entities.filter(e => e.docIds.includes(currentDoc.id)).slice(0, 10) : []),
    [entities, currentDoc],
  );
  const docNotes = useMemo(
    () => (currentDoc ? notes.filter(n => n.docIds.includes(currentDoc.id)) : []),
    [notes, currentDoc],
  );

  if (!currentDoc) {
    return (
      <div>
        <div className="page-head"><h1 className="page-title">{t('reader')}</h1></div>
        <div className="card">
          <Empty icon="file" title="لم يتم اختيار مستند" sub="افتح مستنداً من المكتبة أو من نتائج البحث."
            action={<button className="btn" onClick={() => api.go('library')}>{t('nav_library')}</button>} />
        </div>
      </div>
    );
  }

  const d = currentDoc;
  const matched = terms.length ? chunks.filter(c => tokenize(c.text).some(w => terms.includes(w))) : [];

  return (
    <div>
      <div className="page-head">
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ marginBottom: 8 }}>
            <button className="btn ghost sm" onClick={() => api.go('library')}>← {t('nav_library')}</button>
            <span className="pill accent">{d.type.toUpperCase()}</span>
            <span className="pill">{fmtBytes(d.size)}</span>
            <span className="pill">{d.words} كلمة</span>
            <span className="pill">{d.pages} صفحة</span>
            {d.source === 'demo' && <span className="pill amber">تجريبي</span>}
          </div>
          <h1 className="page-title" style={{ fontSize: 22 }}>{d.title}</h1>
          <div className="page-sub">أُضيف {fmtTime(d.createdAt, lang)} · بصمة SHA-256 <span className="mono tiny">{d.sha256.slice(0, 16)}…</span></div>
        </div>
        <div className="row">
          <div className="searchbox" style={{ width: 230 }}>
            <Icon name="search" size={14} style={{ color: 'var(--text-faint)' }} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('in_doc_search')} />
          </div>
          <button className="btn danger sm" onClick={() => { if (confirm('حذف هذا المستند من الجهاز؟')) api.deleteDoc(d.id); }}>
            <Icon name="trash" size={13} /> {t('delete')}
          </button>
        </div>
      </div>

      {d.error && <div className="card" style={{ borderColor: 'rgba(251,191,36,.4)', marginBottom: 14 }}><div className="small">{d.error}</div></div>}
      {terms.length > 0 && (
        <div className="card flat" style={{ padding: 10, marginBottom: 12 }}>
          <span className="small muted">{matched.length} مقطع يحتوي «{q}»</span>
        </div>
      )}

      <div className="reader-wrap">
        <div className="reader-paper" ref={paperRef} style={{ fontSize: api.fontSize + 1 }}>
          {chunks.length ? chunks.map((c, i) => (
            <div key={c.id} id={'chunk-' + c.id}>
              {c.page && (i === 0 || chunks[i - 1].page !== c.page) && <div className="page-mark">صفحة {c.page}</div>}
              {c.heading && <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--accent-2)', fontSize: 13 }}>{c.heading}</div>}
              <p dangerouslySetInnerHTML={{ __html: terms.length ? highlight(c.text, terms) : c.text.replace(/[<>]/g, s => s === '<' ? '&lt;' : '&gt;').replace(/\n\n/g, '</p><p>') }} />
            </div>
          )) : <div className="faint">لا يوجد نص مستخرج لهذا المستند.</div>}
        </div>

        <div className="grid" style={{ gap: 12 }}>
          <div className="card">
            <div className="card-h"><div className="card-title"><span className="dot" />بيانات المستند</div></div>
            <div className="kv"><span>النوع</span><span>{d.type.toUpperCase()}</span></div>
            <div className="kv"><span>المقاطع المفهرسة</span><span>{d.chunkCount}</span></div>
            <div className="kv"><span>المشروع</span><span>{projects.find(p => p.id === d.projectId)?.name || '—'}</span></div>
            <div className="field" style={{ marginTop: 12 }}>
              <label>{t('projects')}</label>
              <select className="select" value={d.projectId || ''} onChange={e => api.assignDocProject(d.id, e.target.value || undefined)}>
                <option value="">بدون مشروع</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>{t('tags')}</label>
              <div className="row" style={{ marginBottom: 6 }}>
                {d.tags.length ? d.tags.map(tg => (
                  <span key={tg} className="tag">{tg}<button onClick={() => api.toggleDocTag(d.id, tg)} aria-label="remove">×</button></span>
                )) : <span className="faint small">لا وسوم</span>}
              </div>
              <form className="row" onSubmit={e => { e.preventDefault(); if (tagInput.trim()) { api.toggleDocTag(d.id, tagInput.trim()); setTagInput(''); } }}>
                <input className="input" style={{ flex: 1 }} value={tagInput} onChange={e => setTagInput(e.target.value)} placeholder="أضف وسماً…" />
                <button className="btn sm" type="submit">+</button>
              </form>
            </div>
          </div>

          <div className="card">
            <div className="card-h"><div className="card-title"><span className="dot" />كيانات مرتبطة</div><span className="pill">{docEntities.length}</span></div>
            <div className="side-list">
              {docEntities.length ? docEntities.map(e => (
                <div key={e.id} className="note-chip" style={{ cursor: 'pointer' }} onClick={() => api.go('graph')}>
                  <strong>{e.name}</strong> <span className="faint tiny">· {e.type}</span>
                </div>
              )) : <span className="faint small">لا كيانات بعد.</span>}
            </div>
          </div>

          <div className="card">
            <div className="card-h"><div className="card-title"><span className="dot" />ملاحظات على المستند</div><span className="pill">{docNotes.length}</span></div>
            <div className="side-list" style={{ marginBottom: 10 }}>
              {docNotes.map(n => <div key={n.id} className="note-chip"><strong>{n.title}</strong><div className="faint tiny" style={{ marginTop: 4 }}>{n.body.slice(0, 90)}</div></div>)}
              {!docNotes.length && <span className="faint small">لا ملاحظات مرتبطة.</span>}
            </div>
            <form onSubmit={async e => {
              e.preventDefault();
              if (!noteBody.trim()) return;
              await api.saveNote({ title: 'ملاحظة على ' + d.title.slice(0, 30), body: noteBody, docIds: [d.id], tags: [] });
              setNoteBody('');
            }}>
              <textarea className="textarea" style={{ minHeight: 70 }} value={noteBody} onChange={e => setNoteBody(e.target.value)} placeholder="اكتب ملاحظة تُربط بهذا المستند…" />
              <button className="btn sm primary" style={{ marginTop: 8 }} type="submit">{t('save')}</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
