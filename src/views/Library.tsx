import React, { useMemo, useRef, useState } from 'react';
import { Api } from '../api';
import { Icon, Empty } from '../components';
import { Doc, DocType, fmtBytes, fmtTime } from '../lib/core';

const TYPES: (DocType | 'all')[] = ['all', 'pdf', 'docx', 'md', 'txt', 'epub', 'html', 'csv', 'xlsx', 'pptx', 'image'];

export default function Library({ api }: { api: Api }) {
  const { t, docs, lang, projects, tags } = api;
  const [filter, setFilter] = useState<DocType | 'all'>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'new' | 'name' | 'size'>('new');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const list = useMemo(() => {
    let out = docs.filter(d => (filter === 'all' || d.type === filter));
    if (tagFilter) out = out.filter(d => d.tags.includes(tagFilter));
    if (q.trim()) {
      const qq = q.trim().toLowerCase();
      out = out.filter(d => d.title.toLowerCase().includes(qq) || d.text.toLowerCase().includes(qq));
    }
    out = out.slice().sort((a, b) => sort === 'new' ? b.createdAt - a.createdAt : sort === 'name' ? a.title.localeCompare(b.title) : b.size - a.size);
    return out;
  }, [docs, filter, q, sort, tagFilter]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDrag(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) api.importFiles(files);
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('nav_library')}</h1>
          <div className="page-sub">{docs.length} مستند · {docs.reduce((a, d) => a + d.chunkCount, 0)} مقطع مفهرس · كل شيء محفوظ على جهازك.</div>
        </div>
        <div className="row">
          <input ref={fileRef} type="file" multiple hidden onChange={e => { const f = Array.from(e.target.files || []); if (f.length) api.importFiles(f); e.target.value = ''; }} />
          <button className="btn primary" onClick={() => fileRef.current?.click()}><Icon name="upload" size={14} /> {t('import_files')}</button>
        </div>
      </div>

      <div className="card flat" style={{ padding: 12, marginBottom: 14 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="row" style={{ flex: 1, minWidth: 220 }}>
            <div className="searchbox" style={{ flex: 1, maxWidth: 340 }}>
              <Icon name="search" size={14} style={{ color: 'var(--text-faint)' }} />
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="ابحث في العناوين والنصوص…" />
            </div>
            <select className="select" style={{ width: 130 }} value={sort} onChange={e => setSort(e.target.value as any)}>
              <option value="new">الأحدث</option>
              <option value="name">الاسم</option>
              <option value="size">الحجم</option>
            </select>
            <select className="select" style={{ width: 140 }} value={tagFilter} onChange={e => setTagFilter(e.target.value)}>
              <option value="">كل الوسوم</option>
              {tags.map(tg => <option key={tg.id} value={tg.name}>{tg.name}</option>)}
            </select>
          </div>
          <div className="row">
            {TYPES.map(ty => (
              <button key={ty} className={'btn sm' + (filter === ty ? ' primary' : ' ghost')} onClick={() => setFilter(ty)}>
                {ty === 'all' ? 'الكل' : ty.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        className={'drop-zone' + (drag ? ' over' : '')}
        style={{ padding: 14, marginBottom: 14 }}
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
      >
        <span className="faint small">أفلت ملفات هنا لاستيرادها فوراً · أو </span>
        <button className="btn ghost sm" onClick={() => fileRef.current?.click()}>اختر ملفات</button>
      </div>

      <div className="card" style={{ padding: 8 }}>
        {list.length ? list.map(d => (
          <div className="doc-row" key={d.id} onClick={() => api.openDoc(d.id)}>
            <div className="doc-ico">{d.type.toUpperCase().slice(0, 4)}</div>
            <div style={{ minWidth: 0 }}>
              <div className="doc-name">{d.title} {d.status === 'error' && <span className="pill red" style={{ marginInlineStart: 6 }}>خطأ</span>}</div>
              <div className="doc-meta">
                <span>{d.words} كلمة</span><span>·</span><span>{d.pages} صفحة</span><span>·</span>
                <span>{d.chunkCount} مقطع</span><span>·</span><span>{fmtTime(d.createdAt, lang)}</span>
                {d.projectId && <><span>·</span><span>{projects.find(p => p.id === d.projectId)?.name}</span></>}
                {d.tags.map(tg => <span key={tg} className="tag">{tg}</span>)}
              </div>
            </div>
            <div className="row">
              <span className="pill">{fmtBytes(d.size)}</span>
              <button className="icon-btn" aria-label="open" onClick={e => { e.stopPropagation(); api.openDoc(d.id); }}><Icon name="file" size={14} /></button>
            </div>
          </div>
        )) : (
          <Empty
            icon="library"
            title={docs.length ? t('no_results') : t('empty_library')}
            sub={docs.length ? undefined : t('empty_library_sub')}
            action={!docs.length ? <button className="btn primary" onClick={() => fileRef.current?.click()}>{t('import_files')}</button> : undefined}
          />
        )}
      </div>
    </div>
  );
}
