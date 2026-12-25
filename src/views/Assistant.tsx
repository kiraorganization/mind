import React, { useEffect, useRef, useState } from 'react';
import { Api } from '../api';
import { Icon, Empty } from '../components';
import { Message } from '../lib/core';

function inline(text: string, onCite: (n: number) => void, keyBase: string) {
  const parts = text.split(/(\[\d+\]|\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => {
    const cite = p.match(/^\[(\d+)\]$/);
    if (cite) return <span key={keyBase + i} className="cite" onClick={() => onCite(Number(cite[1]))}>{cite[1]}</span>;
    const bold = p.match(/^\*\*([^*]+)\*\*$/);
    if (bold) return <strong key={keyBase + i}>{bold[1]}</strong>;
    return <React.Fragment key={keyBase + i}>{p}</React.Fragment>;
  });
}

function renderAnswer(text: string, onCite: (n: number) => void) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let para: string[] = [];
  const flush = () => {
    if (!para.length) return;
    blocks.push(<p key={'p' + blocks.length} dir="auto" style={{ margin: '0 0 8px' }}>{inline(para.join(' '), onCite, 'p' + blocks.length + '-')}</p>);
    para = [];
  };
  lines.forEach((raw, i) => {
    const line = raw.trimEnd();
    if (!line.trim()) { flush(); return; }
    if (line.startsWith('### ')) { flush(); blocks.push(<div key={'h' + i} dir="auto" style={{ fontWeight: 700, color: 'var(--accent-2)', margin: '4px 0 10px' }}>{line.slice(4)}</div>); return; }
    if (line.startsWith('> ')) { flush(); blocks.push(<div key={'q' + i} dir="auto" className="tiny faint" style={{ borderInlineStart: '2px solid var(--accent-line)', paddingInlineStart: 8, margin: '8px 0' }}>{line.slice(2)}</div>); return; }
    if (/^\*\*[^*]+\*\*$/.test(line.trim())) { flush(); blocks.push(<div key={'b' + i} dir="auto" style={{ fontWeight: 650, fontSize: 13, margin: '10px 0 4px' }}>{line.trim().slice(2, -2)}</div>); return; }
    if (line.trim().startsWith('•')) { flush(); blocks.push(<div key={'l' + i} dir="auto" style={{ margin: '0 0 6px', paddingInlineStart: 4 }}>{inline(line.trim(), onCite, 'l' + i + '-')}</div>); return; }
    para.push(line.trim());
  });
  flush();
  return blocks;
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
                        <span dir="auto" style={{ flex: 1 }}>{c.docTitle}{c.page ? ` — صفحة ${c.page}` : ''}</span>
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
