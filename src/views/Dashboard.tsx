import React, { useMemo, useRef, useState } from 'react';
import { Api } from '../api';
import { Icon, Empty } from '../components';
import { fmtBytes, fmtTime, words } from '../lib/core';
import { suggestLinks } from '../lib/graph';

export default function Dashboard({ api }: { api: Api }) {
  const { t, docs, notes, projects, entities, relations, lang } = api;
  const [q, setQ] = useState('');
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const recentDocs = useMemo(() => docs.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 5), [docs]);
  const recentNotes = useMemo(() => notes.slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4), [notes]);
  const activeProjects = projects.filter(p => p.status === 'active');
  const review = docs.filter(d => d.review || d.status === 'error');
  const totalWords = docs.reduce((a, d) => a + d.words, 0);
  const links = useMemo(() => {
    const out: { docId: string; docTitle: string; reason: string }[] = [];
    for (const d of docs.slice(0, 6)) out.push(...suggestLinks(d, docs, entities).slice(0, 1));
    return out.slice(0, 4);
  }, [docs, entities]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) api.importFiles(files);
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('dash_title')}</h1>
          <div className="page-sub">{t('tagline')}</div>
        </div>
        <div className="row">
          <button className="btn" onClick={() => api.go('assistant')}><Icon name="assistant" size={14} /> {t('nav_assistant')}</button>
          <button className="btn primary" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} /> {t('import_files')}</button>
          <input ref={fileRef} type="file" multiple hidden onChange={e => { const f = Array.from(e.target.files || []); if (f.length) api.importFiles(f); e.target.value = ''; }} />
        </div>
      </div>

      <div className="grid g4" style={{ marginBottom: 16 }}>
        {[
          { v: docs.length, k: t('docs'), i: 'library' },
          { v: notes.length, k: t('notes'), i: 'notes' },
          { v: totalWords.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en'), k: t('words'), i: 'file' },
          { v: entities.length, k: 'كيانات', i: 'graph' },
        ].map((s, i) => (
          <div className="card" key={i}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
              <span className="pill">{s.k}</span>
              <span style={{ color: 'var(--accent-2)' }}><Icon name={s.i} size={16} /></span>
            </div>
            <div className="stat"><span className="v">{s.v}</span><span className="k">{s.k}</span></div>
          </div>
        ))}
      </div>

      <div className="grid g2" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-h">
            <div className="card-title"><span className="dot" />{t('recent_docs')}</div>
            <button className="btn ghost sm" onClick={() => api.go('library')}>الكل</button>
          </div>
          {recentDocs.length ? recentDocs.map(d => (
            <div className="doc-row" key={d.id} onClick={() => api.openDoc(d.id)}>
              <div className="doc-ico">{d.type.toUpperCase().slice(0, 4)}</div>
              <div style={{ minWidth: 0 }}>
                <div className="doc-name">{d.title}</div>
                <div className="doc-meta">
                  <span>{d.words} كلمة</span><span>·</span><span>{d.chunkCount} مقطع</span><span>·</span>
                  <span>{fmtTime(d.createdAt, lang)}</span>
                </div>
              </div>
              <span className="pill">{fmtBytes(d.size)}</span>
            </div>
          )) : <Empty icon="library" title={t('empty_library')} sub={t('empty_library_sub')} />}
        </div>

        <div className="card">
          <div className="card-h">
            <div className="card-title"><span className="dot" />{t('recent_notes')}</div>
            <button className="btn ghost sm" onClick={() => api.go('notes')}>{t('new_note')}</button>
          </div>
          {recentNotes.length ? recentNotes.map(n => (
            <div className="doc-row" key={n.id} onClick={() => api.go('notes')}>
              <div className="doc-ico" style={{ background: 'rgba(34,211,238,.12)', color: 'var(--cyan)', borderColor: 'rgba(34,211,238,.35)' }}><Icon name="notes" size={15} /></div>
              <div style={{ minWidth: 0 }}>
                <div className="doc-name">{n.title}</div>
                <div className="doc-meta"><span>{words(n.body)} كلمة</span><span>·</span><span>{fmtTime(n.updatedAt, lang)}</span></div>
              </div>
              <span className="pill">{n.tags[0] || '—'}</span>
            </div>
          )) : <Empty icon="notes" title="لا ملاحظات بعد" sub="اكتب أول ملاحظة واربطها بمستنداتك." />}
        </div>
      </div>

      <div className="grid g3" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />{t('active_projects')}</div><span className="pill">{activeProjects.length}</span></div>
          {activeProjects.length ? activeProjects.slice(0, 4).map(p => {
            const count = docs.filter(d => d.projectId === p.id).length;
            return (
              <div key={p.id} style={{ padding: '9px 0', borderBottom: '1px dashed var(--line)' }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{p.name}</div>
                <div className="tiny faint" style={{ marginTop: 3 }}>{count} مستند · {p.description.slice(0, 46) || '—'}</div>
              </div>
            );
          }) : <div className="faint small" style={{ padding: '14px 0' }}>لا مشاريع نشطة.</div>}
        </div>

        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />{t('needs_review')}</div><span className="pill amber">{review.length}</span></div>
          {review.length ? review.slice(0, 4).map(d => (
            <div key={d.id} style={{ padding: '9px 0', borderBottom: '1px dashed var(--line)', cursor: 'pointer' }} onClick={() => api.openDoc(d.id)}>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{d.title}</div>
              <div className="tiny faint" style={{ marginTop: 3 }}>{d.error ? d.error.slice(0, 70) : 'يحتاج تأكيداً منك'}</div>
            </div>
          )) : <div className="faint small" style={{ padding: '14px 0' }}>كل شيء مفهرس بلا مشاكل.</div>}
        </div>

        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />{t('link_suggestions')}</div><span className="pill">{links.length}</span></div>
          {links.length ? links.map((l, i) => (
            <div key={i} style={{ padding: '9px 0', borderBottom: '1px dashed var(--line)', cursor: 'pointer' }} onClick={() => api.openDoc(l.docId)}>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{l.docTitle}</div>
              <div className="tiny faint" style={{ marginTop: 3 }}>مصطلحات مشتركة: {l.reason}</div>
            </div>
          )) : <div className="faint small" style={{ padding: '14px 0' }}>استورد مستندين على الأقل ليظهر الربط.</div>}
        </div>
      </div>

      <div
        className={'drop-zone' + (drag ? ' over' : '')}
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
      >
        <div style={{ fontSize: 22, marginBottom: 8, color: 'var(--accent-2)' }}><Icon name="upload" size={22} /></div>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>أفلت ملفاتك هنا لاستيرادها</div>
        <div className="faint small">PDF · DOCX · TXT · MD · EPUB · HTML · CSV · XLSX · PPTX · صور — تُعالج على جهازك ولا تُرفع لأي خادم.</div>
        <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
          <button className="btn" onClick={() => fileRef.current?.click()}>{t('import_files')}</button>
          {!docs.length && <button className="btn ghost" onClick={api.seedDemo}>{t('demo_data')}</button>}
        </div>
      </div>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />{t('storage_sync')}</div><span className={'pill ' + (api.syncEvents[0]?.verified ? 'green' : '')}>{api.syncEvents[0]?.verified ? t('verified') : 'محلي فقط'}</span></div>
          <div className="kv"><span>التخزين المستخدم</span><span>{fmtBytes(api.storage.used)}</span></div>
          <div className="kv"><span>سعة الجهاز المتاحة للتطبيق</span><span>{api.storage.quota ? fmtBytes(api.storage.quota) : '—'}</span></div>
          <div className="kv"><span>آخر حزمة مزامنة/نسخ</span><span>{api.syncEvents[0] ? fmtTime(api.syncEvents[0].ts, lang) : 'لا يوجد'}</span></div>
          <div className="kv"><span>معرّف الجهاز</span><span className="mono">{api.deviceId}</span></div>
          <button className="btn sm" style={{ marginTop: 12 }} onClick={() => api.go('sync')}>{t('nav_sync')}</button>
        </div>
        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />اسأل مكتبتك</div></div>
          <form onSubmit={e => { e.preventDefault(); if (q.trim()) { api.ask(q); api.go('assistant'); setQ(''); } }}>
            <textarea className="textarea" style={{ minHeight: 78 }} value={q} onChange={e => setQ(e.target.value)} placeholder={t('ask_placeholder')} />
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 10 }}>
              <span className="tiny faint">{relations.length} علاقة · {entities.length} كيان في الخريطة</span>
              <button className="btn primary sm" type="submit">{t('ask')}</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
