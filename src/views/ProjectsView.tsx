import React, { useState } from 'react';
import { Api } from '../api';
import { Icon, Empty } from '../components';
import { fmtTime } from '../lib/core';

export default function ProjectsView({ api }: { api: Api }) {
  const { t, projects, docs, notes, lang } = api;
  const [form, setForm] = useState<{ id?: string; name: string; description: string; status: 'active' | 'paused' | 'done' } | null>(null);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('projects_title')}</h1>
          <div className="page-sub">اجمع المستندات والملاحظات في مشاريع، وتابع حالتها.</div>
        </div>
        <button className="btn primary" onClick={() => setForm({ name: '', description: '', status: 'active' })}><Icon name="plus" size={14} /> {t('new_project')}</button>
      </div>

      <div className="grid g3" style={{ marginBottom: 16 }}>
        {projects.map(p => {
          const pdocs = docs.filter(d => d.projectId === p.id);
          const pnotes = notes.filter(n => n.projectId === p.id);
          return (
            <div key={p.id} className="card">
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <strong style={{ fontSize: 14 }}>{p.name}</strong>
                <span className={'pill ' + (p.status === 'active' ? 'green' : p.status === 'done' ? '' : 'amber')}>
                  {p.status === 'active' ? 'نشط' : p.status === 'done' ? 'مكتمل' : 'متوقف'}
                </span>
              </div>
              <div className="small muted" style={{ lineHeight: 1.7, minHeight: 40 }}>{p.description || '—'}</div>
              <div className="row" style={{ margin: '10px 0' }}>
                <span className="pill">{pdocs.length} مستند</span>
                <span className="pill">{pnotes.length} ملاحظة</span>
                <span className="tiny faint" style={{ marginInlineStart: 'auto' }}>{fmtTime(p.createdAt, lang)}</span>
              </div>
              <div className="side-list" style={{ marginBottom: 10 }}>
                {pdocs.slice(0, 3).map(d => <div key={d.id} className="note-chip" style={{ cursor: 'pointer' }} onClick={() => api.openDoc(d.id)}>{d.title}</div>)}
              </div>
              <div className="row">
                <button className="btn sm" onClick={() => setForm({ id: p.id, name: p.name, description: p.description, status: p.status })}>تعديل</button>
                <button className="btn sm danger" onClick={async () => { if (confirm('حذف المشروع؟ المستندات لن تُحذف.')) await api.deleteProject(p.id); }}>{t('delete')}</button>
              </div>
            </div>
          );
        })}
        {!projects.length && <div className="card" style={{ gridColumn: '1 / -1' }}><Empty icon="projects" title="لا مشاريع" sub="أنشئ مشروعاً واربط به مستنداتك." /></div>}
      </div>

      {form && (
        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />{form.id ? 'تعديل مشروع' : 'مشروع جديد'}</div></div>
          <form onSubmit={async e => {
            e.preventDefault();
            if (!form.name.trim()) return;
            await api.saveProject(form);
            setForm(null);
            api.toast('تم حفظ المشروع', 'ok');
          }}>
            <div className="grid g2">
              <div className="field"><label>{t('title')}</label><input className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} autoFocus /></div>
              <div className="field"><label>الحالة</label>
                <select className="select" value={form.status} onChange={e => setForm({ ...form, status: e.target.value as any })}>
                  <option value="active">نشط</option><option value="paused">متوقف</option><option value="done">مكتمل</option>
                </select>
              </div>
            </div>
            <div className="field"><label>الوصف</label><textarea className="textarea" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
            <div className="row">
              <button className="btn primary" type="submit">{t('save')}</button>
              <button className="btn ghost" type="button" onClick={() => setForm(null)}>{t('cancel')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
