import React, { useState } from 'react';
import { Api } from '../api';
import { Icon, Empty } from '../components';
import { fmtTime, words } from '../lib/core';

export default function NotesView({ api }: { api: Api }) {
  const { t, notes, docs, projects, lang } = api;
  const [editing, setEditing] = useState<{ id?: string; title: string; body: string; tags: string; docIds: string[]; projectId?: string } | null>(null);
  const [q, setQ] = useState('');

  const list = notes
    .filter(n => !q || n.title.includes(q) || n.body.includes(q))
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const start = (n?: typeof notes[number]) => setEditing(n
    ? { id: n.id, title: n.title, body: n.body, tags: n.tags.join(', '), docIds: n.docIds, projectId: n.projectId }
    : { title: '', body: '', tags: '', docIds: [] });

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('notes_title')}</h1>
          <div className="page-sub">ملاحظاتك تُربط بالمستندات والمشاريع، وتظهر داخل البحث ولوحة التحكم.</div>
        </div>
        <div className="row">
          <div className="searchbox" style={{ width: 200 }}>
            <Icon name="search" size={14} style={{ color: 'var(--text-faint)' }} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="بحث في الملاحظات…" />
          </div>
          <button className="btn primary" onClick={() => start()}><Icon name="plus" size={14} /> {t('new_note')}</button>
        </div>
      </div>

      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="grid" style={{ gap: 10 }}>
          {list.length ? list.map(n => (
            <div key={n.id} className="card" style={{ padding: 14, cursor: 'pointer' }} onClick={() => start(n)}>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                <strong style={{ fontSize: 13.5 }}>{n.title}</strong>
                <span className="pill">{words(n.body)} كلمة</span>
              </div>
              <div className="small muted" style={{ lineHeight: 1.7, maxHeight: 60, overflow: 'hidden' }}>{n.body.slice(0, 180)}</div>
              <div className="row" style={{ marginTop: 8 }}>
                {n.tags.map(tg => <span key={tg} className="tag">{tg}</span>)}
                {n.docIds.length > 0 && <span className="pill accent">{n.docIds.length} مستند مرتبط</span>}
                <span className="tiny faint" style={{ marginInlineStart: 'auto' }}>{fmtTime(n.updatedAt, lang)}</span>
              </div>
            </div>
          )) : <div className="card"><Empty icon="notes" title="لا ملاحظات" sub="اكتب أول ملاحظة." action={<button className="btn" onClick={() => start()}>{t('new_note')}</button>} /></div>}
        </div>

        <div className="card" style={{ position: 'sticky', top: 0 }}>
          {!editing ? (
            <Empty icon="notes" title="اختر ملاحظة" sub="أو أنشئ واحدة جديدة." />
          ) : (
            <form onSubmit={async e => {
              e.preventDefault();
              if (!editing.title.trim()) return;
              await api.saveNote({
                id: editing.id, title: editing.title, body: editing.body,
                tags: editing.tags.split(',').map(s => s.trim()).filter(Boolean),
                docIds: editing.docIds, projectId: editing.projectId,
              });
              api.toast('تم حفظ الملاحظة', 'ok');
              setEditing(null);
            }}>
              <div className="field"><label>{t('title')}</label>
                <input className="input" value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} autoFocus />
              </div>
              <div className="field"><label>{t('body')}</label>
                <textarea className="textarea" style={{ minHeight: 200 }} value={editing.body} onChange={e => setEditing({ ...editing, body: e.target.value })} />
              </div>
              <div className="field"><label>{t('tags')} (فاصلة بينها)</label>
                <input className="input" value={editing.tags} onChange={e => setEditing({ ...editing, tags: e.target.value })} placeholder="أفكار, مشروع" />
              </div>
              <div className="field"><label>{t('projects')}</label>
                <select className="select" value={editing.projectId || ''} onChange={e => setEditing({ ...editing, projectId: e.target.value || undefined })}>
                  <option value="">بدون</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="field"><label>مستندات مرتبطة</label>
                <select className="select" multiple size={4} value={editing.docIds} onChange={e => setEditing({ ...editing, docIds: Array.from(e.target.selectedOptions).map(o => o.value) })}>
                  {docs.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
              </div>
              <div className="row">
                <button className="btn primary" type="submit">{t('save')}</button>
                <button className="btn ghost" type="button" onClick={() => setEditing(null)}>{t('cancel')}</button>
                {editing.id && <button className="btn danger" type="button" onClick={async () => { await api.deleteNote(editing.id!); setEditing(null); }}>{t('delete')}</button>}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
