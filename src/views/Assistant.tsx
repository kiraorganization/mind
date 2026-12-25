import React, { useEffect, useRef, useState } from 'react';
import { Api } from '../api';
import { Icon, Empty } from '../components';
import { Message } from '../lib/core';

function renderAnswer(text: string, onCite: (n: number) => void) {
  const parts = text.split(/(\[\d+\])/g);
  return parts.map((p, i) => {
    const m = p.match(/^\[(\d+)\]$/);
    if (m) return <span key={i} className="cite" onClick={() => onCite(Number(m[1]))}>{m[1]}</span>;
    const bold = p.split(/(\*\*[^*]+\*\*)/g).map((seg, j) => {
      const b = seg.match(/^\*\*([^*]+)\*\*$/);
      if (b) return <strong key={j}>{b[1]}</strong>;
      return <span key={j}>{seg}</span>;
    });
    if (p.startsWith('### ')) return <div key={i} style={{ fontWeight: 700, margin: '2px 0 8px', color: 'var(--accent-2)' }}>{p.slice(4)}</div>;
    if (p.startsWith('> ')) return <div key={i} className="tiny faint" style={{ borderInlineStart: '2px solid var(--accent-line)', paddingInlineStart: 8, marginTop: 8 }}>{p.slice(2)}</div>;
    return <div key={i} style={{ whiteSpace: 'pre-wrap' }}>{bold}</div>;
  });
}

export default function Assistant({ api }: { api: Api }) {
  const { t, msgs, docs, provider } = api;
  const [q, setQ] = useState('');
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [msgs.length, api.asking]);

  const send = async () => {
    const text = q.trim();
    if (!text) return;
    setQ('');
    await api.ask(text);
  };

  const suggestions = docs.length
    ? [`لخص «${docs[0].title}»`, 'ما أهم النقاط المشتركة بين مستنداتي؟', `قارن «${docs[0].title}» و «${docs[1]?.title || docs[0].title}»`]
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 130px)' }}>
      <div className="page-head" style={{ marginBottom: 12 }}>
        <div>
          <h1 className="page-title">{t('assistant_title')}</h1>
          <div className="page-sub">{t('assistant_sub')}</div>
        </div>
        <div className="row">
          <span className={'pill ' + (provider.enabled && provider.apiKey ? 'green' : '')}>
            {provider.enabled && provider.apiKey ? `${provider.model}` : 'محرك محلي (بدون مفتاح)'}
          </span>
          <button className="btn ghost sm" onClick={api.clearChat}>مسح المحادثة</button>
        </div>
      </div>

      <div className="chat-scroll" ref={scroller}>
        {!msgs.length && (
          <div className="card" style={{ margin: '10px 0' }}>
            <Empty icon="assistant" title="اسأل مكتبتك" sub="سأبحث في مستنداتك وأجيب بجمل من مصادرها مع رقم المقطع والصفحة. لو الدليل غير كافٍ سأقول ذلك بدلاً من اختراع إجابة." />
            <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
              {suggestions.map(s => <button key={s} className="btn sm" onClick={() => api.ask(s)}>{s}</button>)}
            </div>
          </div>
        )}
        {msgs.map((m: Message) => (
          <div key={m.id} className={'msg ' + m.role}>
            <div className="avatar">{m.role === 'user' ? (api.lang === 'ar' ? 'أنا' : 'Me') : 'K'}</div>
            <div className="bubble">
              <div className="body">
                {m.role === 'assistant' && (
                  <div className="answer-kind">
                    <span className={'pill ' + (m.kind === 'insufficient' ? 'amber' : m.kind === 'external' ? 'accent' : m.kind === 'inference' ? 'accent' : 'green')}>
                      {m.kind === 'insufficient' ? 'لا توجد أدلة كافية' : m.kind === 'external' ? 'نموذج خارجي + مصادر' : m.kind === 'inference' ? 'استنتاج من عدة مصادر' : 'من المصادر'}
                    </span>
                  </div>
                )}
                {m.role === 'assistant'
                  ? renderAnswer(m.text, n => {
                    const c = m.citations?.find(x => x.n === n);
                    if (c) api.openDoc(c.docId);
                  })
                  : <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>}
                {!!m.citations?.length && (
                  <div className="sources">
                    {m.citations.map(c => (
                      <div key={c.chunkId} className="source-row" onClick={() => api.openDoc(c.docId)}>
                        <span className="cite">{c.n}</span>
                        <span style={{ flex: 1 }}>{c.docTitle}{c.page ? ` — صفحة ${c.page}` : ''}</span>
                        <span className="tiny faint">فتح</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
        {api.asking && (
          <div className="msg assistant">
            <div className="avatar">K</div>
            <div className="bubble"><div className="body"><span className="spin" /> أبحث في مستنداتك…</div></div>
          </div>
        )}
      </div>

      <div className="composer">
        <textarea
          className="textarea"
          value={q}
          onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder={t('ask_placeholder')}
          aria-label={t('ask_placeholder')}
        />
        <button className="btn primary" onClick={send} disabled={api.asking || !q.trim()}>
          <Icon name="assistant" size={14} /> {t('send')}
        </button>
      </div>
    </div>
  );
}
