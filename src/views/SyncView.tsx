import React, { useRef, useState } from 'react';
import { Api } from '../api';
import { Icon, Empty } from '../components';
import { fmtBytes, fmtTime } from '../lib/core';

export default function SyncView({ api }: { api: Api }) {
  const { t, lang, syncEvents, deviceId, storage } = api;
  const [encrypt, setEncrypt] = useState(false);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState<string>('');
  const [importPass, setImportPass] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const doExport = async () => {
    if (encrypt && pass.length < 8) { api.toast('كلمة المرور يجب أن تكون 8 أحرف على الأقل.', 'err'); return; }
    setBusy('export');
    try {
      const res = await api.exportBundle(encrypt, pass);
      setResult(`تم تصدير حزمة ${encrypt ? 'مشفّرة' : 'غير مشفّرة'} · بصمة ${res.checksum.slice(0, 16)}…`);
      api.toast('تم تنزيل الحزمة والتحقق من بصمتها.', 'ok');
    } catch (e: any) {
      api.toast('فشل التصدير: ' + (e?.message || e), 'err');
    } finally { setBusy(''); }
  };

  const doImport = async (file: File) => {
    setBusy('import');
    try {
      const res = await api.importBundle(file, importPass || undefined);
      setResult(`تم التحقق من الحزمة ✓ · أُضيف ${res.added} · حُدّث ${res.updated} · تعارضات ${res.conflicts} (بقي المحلي)`);
      api.toast('تمت الاستعادة والتحقق من البصمة.', 'ok');
    } catch (e: any) {
      api.toast('فشل الاستيراد: ' + (e?.message || e), 'err');
      setResult('فشل التحقق: ' + (e?.message || e));
    } finally { setBusy(''); }
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('sync_title')}</h1>
          <div className="page-sub">
            مزامنة KIRA MIND تعمل بملفات: تصدّر حزمة موقّعة بالبصمة، تنقلها لأي جهاز، وتستوردها هناك مع كشف التعارضات.
            لا يوجد خادم سحابي، ولا يُقال إن البيانات «تزامنت» إلا بعد نجاح التحقق.
          </div>
        </div>
      </div>

      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />تصدير حزمة</div></div>
          <div className="kv"><span>المستندات</span><span>{api.docs.length}</span></div>
          <div className="kv"><span>الملاحظات</span><span>{api.notes.length}</span></div>
          <div className="kv"><span>الكيانات والعلاقات</span><span>{api.entities.length} / {api.relations.length}</span></div>
          <div className="kv"><span>التخزين المستخدم</span><span>{fmtBytes(storage.used)}</span></div>
          <div className="field" style={{ marginTop: 14 }}>
            <label className="row" style={{ justifyContent: 'space-between' }}>
              <span>تشفير الحزمة (AES-256-GCM + PBKDF2)</span>
              <input type="checkbox" checked={encrypt} onChange={e => setEncrypt(e.target.checked)} />
            </label>
            {encrypt && <input className="input" type="password" value={pass} onChange={e => setPass(e.target.value)} placeholder="كلمة مرور الحزمة (8 أحرف على الأقل)" />}
          </div>
          <button className="btn primary" onClick={doExport} disabled={busy !== ''}>
            {busy === 'export' ? <span className="spin" /> : <Icon name="upload" size={14} />} تصدير {encrypt ? 'مشفّرة' : 'الآن'}
          </button>
          <div className="tiny faint" style={{ marginTop: 10 }}>
            الحزمة تحتوي نصوص المستندات والبيانات الوصفية. ملفات PDF الأصلية تبقى على الجهاز ولا تُضمَّن.
          </div>
        </div>

        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />استيراد / استعادة</div></div>
          <div className="field">
            <label>كلمة مرور الحزمة (إن كانت مشفّرة)</label>
            <input className="input" type="password" value={importPass} onChange={e => setImportPass(e.target.value)} placeholder="اتركها فارغة للحزم غير المشفّرة" />
          </div>
          <input ref={fileRef} type="file" accept=".json,.kmbundle,.kmenc" hidden onChange={e => { const f = e.target.files?.[0]; if (f) doImport(f); e.target.value = ''; }} />
          <button className="btn" onClick={() => fileRef.current?.click()} disabled={busy !== ''}>
            {busy === 'import' ? <span className="spin" /> : <Icon name="download" size={14} />} اختر حزمة
          </button>
          <div className="tiny faint" style={{ marginTop: 10 }}>
            يتم التحقق من بصمة SHA-256 قبل أي كتابة. لو كانت البصمة لا تطابق المحتوى، يُرفض الملف ولا يُكتب شيء.
          </div>
          {result && <div className="card flat" style={{ marginTop: 14, fontSize: 12 }}>{result}</div>}
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-h"><div className="card-title"><span className="dot" />سجل المزامنة</div><span className="pill">{syncEvents.length}</span></div>
        {syncEvents.length ? syncEvents.map(ev => (
          <div key={ev.id} className="row" style={{ justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px dashed var(--line)' }}>
            <div>
              <div className="small" style={{ fontWeight: 600 }}>{ev.kind}</div>
              <div className="tiny faint" style={{ marginTop: 3 }}>{ev.detail}</div>
            </div>
            <div className="row">
              <span className={'pill ' + (ev.verified ? 'green' : 'red')}>{ev.verified ? t('verified') : 'فشل'}</span>
              <span className="tiny faint">{fmtTime(ev.ts, lang)}</span>
            </div>
          </div>
        )) : <Empty icon="sync" title="لا عمليات بعد" sub="صدّر أول حزمة لتظهر هنا مع حالة التحقق." />}
        <div className="divider" />
        <div className="tiny faint">معرّف الجهاز: <span className="mono">{deviceId}</span></div>
      </div>
    </div>
  );
}
