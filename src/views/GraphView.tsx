import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Api } from '../api';
import { Icon, Modal } from '../components';
import { buildGraph, findDuplicates, stepLayout, GraphNode, GraphEdge } from '../lib/graph';

const COLORS = { entity: '#a78bfa', doc: '#22d3ee', note: '#34d399' };

export default function GraphView({ api }: { api: Api }) {
  const { t, docs, notes, entities, relations } = api;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [onlyEntities, setOnlyEntities] = useState(false);
  const [q, setQ] = useState('');
  const [showDup, setShowDup] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDef, setNewDef] = useState('');
  const [relTo, setRelTo] = useState('');
  const [relType, setRelType] = useState<'related' | 'part_of' | 'contrast' | 'mentions'>('related');

  const graph = useMemo(() => buildGraph(docs, notes, entities, relations), [docs, notes, entities, relations]);
  const nodesRef = useRef<GraphNode[]>([]);
  const edgesRef = useRef<GraphEdge[]>([]);
  const viewRef = useRef({ scale: 1, ox: 0, oy: 0 });
  const dragRef = useRef<{ id: string | null; dx: number; dy: number }>({ id: null, dx: 0, dy: 0 });

  useEffect(() => {
    nodesRef.current = graph.nodes.map(n => ({ ...n }));
    edgesRef.current = graph.edges.map(e => ({ ...e }));
  }, [graph]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    let raf = 0;
    let ticks = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const W = rect.width, H = rect.height;
      const nodes = nodesRef.current.filter(n => (!onlyEntities || n.kind === 'entity'));
      const ids = new Set(nodes.map(n => n.id));
      const edges = edgesRef.current.filter(e => ids.has(e.from) && ids.has(e.to));

      if (ticks < 600) { stepLayout(nodes, edges, W, H); ticks++; }

      ctx.clearRect(0, 0, W, H);
      const highlight = q.trim() ? q.trim().toLowerCase() : '';

      for (const e of edges) {
        const a = nodes.find(n => n.id === e.from), b = nodes.find(n => n.id === e.to);
        if (!a || !b) continue;
        const isSel = selected === a.id || selected === b.id;
        ctx.strokeStyle = isSel ? 'rgba(196,181,253,0.75)' : 'rgba(167,139,250,0.20)';
        ctx.lineWidth = isSel ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      for (const n of nodes) {
        const base = COLORS[n.kind];
        const dim = highlight && !n.label.toLowerCase().includes(highlight);
        const isSel = selected === n.id;
        ctx.globalAlpha = dim ? 0.22 : 1;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + (isSel ? 3 : 0), 0, Math.PI * 2);
        ctx.fillStyle = base;
        ctx.shadowColor = base;
        ctx.shadowBlur = isSel ? 22 : 10;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = dim ? 0.3 : 0.92;
        ctx.fillStyle = '#ded8ee';
        ctx.font = `${n.kind === 'doc' ? 11 : 10}px Inter, Tahoma, sans-serif`;
        ctx.textAlign = 'center';
        const label = n.label.length > 26 ? n.label.slice(0, 25) + '…' : n.label;
        ctx.fillText(label, n.x, n.y + n.r + 13);
        ctx.globalAlpha = 1;
      }
    };

    const loop = () => { draw(); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [onlyEntities, q, selected]);

  const nodeAt = (x: number, y: number): GraphNode | null => {
    const nodes = nodesRef.current.filter(n => !onlyEntities || n.kind === 'entity');
    for (const n of nodes) {
      const dx = x - n.x, dy = y - n.y;
      if (dx * dx + dy * dy <= (n.r + 8) * (n.r + 8)) return n;
    }
    return null;
  };

  const pos = (e: React.MouseEvent) => {
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const sel = entities.find(e => e.id === selected) || docs.find(d => d.id === selected) || notes.find(n => n.id === selected);
  const selEntities = entities.filter(e => e.id === selected);
  const relOf = relations.filter(r => r.from === selected || r.to === selected);
  const dupes = useMemo(() => findDuplicates(entities), [entities]);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('graph_title')}</h1>
          <div className="page-sub">{t('graph_sub')}</div>
        </div>
        <div className="row">
          <button className="btn sm" onClick={() => setShowAdd(true)}><Icon name="plus" size={13} /> كيان</button>
          <button className="btn sm" onClick={() => setShowDup(true)}>تكرارات ({dupes.length})</button>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) 320px', alignItems: 'start' }}>
        <div className="graph-canvas-wrap">
          <canvas
            ref={canvasRef}
            className="graph-canvas"
            onMouseDown={e => {
              const { x, y } = pos(e);
              const n = nodeAt(x, y);
              if (n) { dragRef.current = { id: n.id, dx: x - n.x, dy: y - n.y }; setSelected(n.id); }
            }}
            onMouseMove={e => {
              const { x, y } = pos(e);
              if (dragRef.current.id) {
                const n = nodesRef.current.find(nn => nn.id === dragRef.current.id);
                if (n) { n.x = x - dragRef.current.dx; n.y = y - dragRef.current.dy; n.vx = 0; n.vy = 0; }
              }
            }}
            onMouseUp={() => { dragRef.current = { id: null, dx: 0, dy: 0 }; }}
            onMouseLeave={() => { dragRef.current = { id: null, dx: 0, dy: 0 }; }}
          />
          <div className="graph-tools">
            <input className="input" style={{ width: 190, padding: '6px 10px' }} value={q} onChange={e => setQ(e.target.value)} placeholder="إبراز عنصر…" />
            <button className={'btn sm' + (onlyEntities ? ' primary' : '')} onClick={() => setOnlyEntities(v => !v)}>
              {onlyEntities ? 'المفاهيم فقط' : 'الكل'}
            </button>
          </div>
          <div className="graph-legend">
            <span><i style={{ background: COLORS.entity }} />مفهوم</span>
            <span><i style={{ background: COLORS.doc }} />مستند</span>
            <span><i style={{ background: COLORS.note }} />ملاحظة</span>
            <span className="faint">{graph.nodes.length} عقدة · {graph.edges.length} رابط</span>
          </div>
        </div>

        <div className="grid" style={{ gap: 12 }}>
          <div className="card">
            <div className="card-h"><div className="card-title"><span className="dot" />العنصر المحدد</div></div>
            {!sel ? (
              <div className="faint small">اضغط أي عقدة لعرض تعريفها وملفاتها وعلاقاتها. اسحب العقد لترتيب الخريطة.</div>
            ) : (
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>{(sel as any).name || (sel as any).title}</div>
                <div className="row" style={{ marginBottom: 10 }}>
                  <span className="pill accent">{selEntities.length ? (sel as any).type : ((sel as any).type || 'doc')}</span>
                  <span className="pill">{relOf.length} علاقة</span>
                </div>
                {selEntities.length > 0 && (
                  <form onSubmit={async e => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    await api.saveEntity({ ...selEntities[0], definition: String(fd.get('def') || '') });
                    api.toast('تم حفظ التعريف', 'ok');
                  }}>
                    <div className="field">
                      <label>التعريف (مكتوب بواسطتك)</label>
                      <textarea className="textarea" name="def" style={{ minHeight: 70 }} defaultValue={selEntities[0].definition || ''} />
                    </div>
                    <button className="btn sm" type="submit">{t('save')}</button>
                  </form>
                )}
                {selEntities.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <div className="tiny faint" style={{ marginBottom: 6 }}>مستندات تذكر هذا المفهوم ({(sel as any).docIds?.length || 0})</div>
                    <div className="side-list">
                      {((sel as any).docIds || []).map((id: string) => {
                        const doc = docs.find(d => d.id === id);
                        return doc ? <div key={id} className="note-chip" style={{ cursor: 'pointer' }} onClick={() => api.openDoc(doc.id)}>{doc.title}</div> : null;
                      })}
                    </div>
                  </div>
                )}
                <div className="divider" />
                <div className="tiny faint" style={{ marginBottom: 6 }}>العلاقات</div>
                <div className="side-list">
                  {relOf.map(r => {
                    const otherId = r.from === selected ? r.to : r.from;
                    const other = entities.find(e => e.id === otherId) || docs.find(d => d.id === otherId) || notes.find(n => n.id === otherId);
                    return (
                      <div key={r.id} className="note-chip row" style={{ justifyContent: 'space-between' }}>
                        <span>{(other as any)?.name || (other as any)?.title || otherId} <span className="faint tiny">({r.type}{r.source === 'manual' ? ' · يدوي' : ''})</span></span>
                        {r.source === 'manual' && <button className="btn ghost sm" onClick={() => api.deleteRelation(r.id)}>×</button>}
                      </div>
                    );
                  })}
                  {!relOf.length && <span className="faint small">لا علاقات.</span>}
                </div>
                <form className="row" style={{ marginTop: 10 }} onSubmit={async e => {
                  e.preventDefault();
                  if (!relTo) return;
                  await api.addRelation(selected!, relTo, relType);
                  setRelTo('');
                }}>
                  <select className="select" style={{ flex: 1 }} value={relTo} onChange={e => setRelTo(e.target.value)}>
                    <option value="">اربط بـ…</option>
                    {entities.filter(e => e.id !== selected).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                    {docs.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
                  </select>
                  <select className="select" style={{ width: 96 }} value={relType} onChange={e => setRelType(e.target.value as any)}>
                    <option value="related">مرتبط</option>
                    <option value="part_of">جزء من</option>
                    <option value="contrast">مقابل</option>
                    <option value="mentions">يذكر</option>
                  </select>
                  <button className="btn sm primary" type="submit">ربط</button>
                </form>
              </div>
            )}
          </div>
          <div className="card">
            <div className="card-h"><div className="card-title"><span className="dot" />أكثر المفاهيم ظهوراً</div></div>
            <div className="row">
              {entities.slice().sort((a, b) => b.docIds.length - a.docIds.length).slice(0, 12).map(e => (
                <button key={e.id} className="tag" onClick={() => setSelected(e.id)}>{e.name}</button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {showAdd && (
        <Modal title="إضافة كيان" onClose={() => setShowAdd(false)} footer={
          <>
            <button className="btn ghost" onClick={() => setShowAdd(false)}>{t('cancel')}</button>
            <button className="btn primary" onClick={async () => {
              if (!newName.trim()) return;
              await api.saveEntity({ name: newName.trim(), definition: newDef, type: 'concept' });
              setNewName(''); setNewDef(''); setShowAdd(false);
            }}>{t('save')}</button>
          </>
        }>
          <div className="field"><label>الاسم</label><input className="input" value={newName} onChange={e => setNewName(e.target.value)} autoFocus /></div>
          <div className="field"><label>تعريف مختصر</label><textarea className="textarea" value={newDef} onChange={e => setNewDef(e.target.value)} /></div>
        </Modal>
      )}

      {showDup && (
        <Modal title="كيانات محتملة التكرار" onClose={() => setShowDup(false)} wide>
          {dupes.length ? dupes.map((d, i) => (
            <div key={i} className="row" style={{ justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px dashed var(--line)' }}>
              <div>
                <strong style={{ fontSize: 13 }}>{d.a.name}</strong> <span className="faint">↔</span> <strong style={{ fontSize: 13 }}>{d.b.name}</strong>
                <div className="tiny faint">{d.reason === 'same' ? 'نفس الاسم بعد التطبيع' : 'اسم متقارب جداً'}</div>
              </div>
              <button className="btn sm" onClick={async () => { await api.mergeEntity(d.a.id, d.b.id); setShowDup(false); }}>دمج في الأول</button>
            </div>
          )) : <div className="faint small">لا تكرارات محتملة.</div>}
        </Modal>
      )}
    </div>
  );
}
