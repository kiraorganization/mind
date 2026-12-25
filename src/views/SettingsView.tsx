import React, { useRef, useState } from 'react';
import { Api } from '../api';
import { Icon, Modal, Switch } from '../components';
import { fmtTime } from '../lib/core';
import { PLUGIN_TEMPLATE } from '../lib/plugins';

export default function SettingsView({ api }: { api: Api }) {
  const { t, lang, provider } = api;
  const [pass, setPass] = useState('');
  const [pcfg, setPcfg] = useState(provider);
  const [pluginSrc, setPluginSrc] = useState('');
  const [pluginName, setPluginName] = useState('');
  const [showTemplate, setShowTemplate] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const pluginFile = useRef<HTMLInputElement>(null);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('settings_title')}</h1>
          <div className="page-sub">المظهر، اللغة، المزوّد الخارجي الاختياري، الأمان، والإضافات.</div>
        </div>
      </div>

      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />{t('theme')} واللغة</div></div>
          <div className="field">
            <label>{t('theme')}</label>
            <div className="row">
              <button className={'btn sm' + (api.theme === 'dark' ? ' primary' : '')} onClick={() => api.setTheme('dark')}>{t('dark')}</button>
              <button className={'btn sm' + (api.theme === 'light' ? ' primary' : '')} onClick={() => api.setTheme('light')}>{t('light')}</button>
            </div>
          </div>
          <div className="field">
            <label>{t('language')}</label>
            <div className="row">
              <button className={'btn sm' + (lang === 'ar' ? ' primary' : '')} onClick={() => api.setLang('ar')}>العربية (RTL)</button>
              <button className={'btn sm' + (lang === 'en' ? ' primary' : '')} onClick={() => api.setLang('en')}>English (LTR)</button>
            </div>
          </div>
          <div className="field">
            <label>{t('font_size')}: {api.fontSize}px</label>
            <input type="range" min={13} max={20} value={api.fontSize} onChange={e => api.setFontSize(Number(e.target.value))} />
          </div>
        </div>

        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />{t('provider')}</div>
            <Switch on={pcfg.enabled} onChange={v => { const n = { ...pcfg, enabled: v }; setPcfg(n); api.setProvider(n); }} label="provider" />
          </div>
          <div className="tiny faint" style={{ marginBottom: 10 }}>
            اختياري تماماً. بدون مفتاح يعمل التطبيق بمحرك محلي يستخرج الجواب من مستنداتك. المفتاح يُخزَّن محلياً على جهازك فقط، ويُرسل للمزوّد الذي تختاره وحده عند استخدامه.
          </div>
          <div className="field"><label>{t('base_url')}</label><input className="input" value={pcfg.baseUrl} onChange={e => setPcfg({ ...pcfg, baseUrl: e.target.value })} /></div>
          <div className="field"><label>{t('model')}</label><input className="input" value={pcfg.model} onChange={e => setPcfg({ ...pcfg, model: e.target.value })} /></div>
          <div className="field"><label>{t('api_key')}</label><input className="input" type="password" value={pcfg.apiKey} onChange={e => setPcfg({ ...pcfg, apiKey: e.target.value })} placeholder="sk-…" /></div>
          <button className="btn primary sm" onClick={() => { api.setProvider(pcfg); api.toast('تم حفظ إعدادات المزوّد', 'ok'); }}>{t('save')}</button>
        </div>

        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />{t('security')}</div></div>
          <div className="kv"><span>حالة القفل</span><span>{api.lock?.enabled ? 'مفعّل' : 'غير مفعّل'}</span></div>
          <div className="field" style={{ marginTop: 12 }}>
            <label>{api.lock?.enabled ? 'تغيير كلمة المرور' : t('set_lock')}</label>
            <input className="input" type="password" value={pass} onChange={e => setPass(e.target.value)} placeholder="8 أحرف على الأقل" />
          </div>
          <div className="row">
            <button className="btn sm" onClick={async () => {
              if (pass.length < 8) { api.toast('كلمة المرور قصيرة (8 أحرف على الأقل).', 'err'); return; }
              await api.setLockPassphrase(pass); setPass(''); api.toast('تم تعيين القفل', 'ok');
            }}>{t('save')}</button>
            {api.lock?.enabled && <button className="btn sm" onClick={() => api.lockNow()}>{t('lock_now')}</button>}
            {api.lock?.enabled && <button className="btn sm danger" onClick={async () => { await api.setLockPassphrase(null); api.toast('تم إلغاء القفل', 'ok'); }}>إلغاء القفل</button>}
          </div>
          <div className="divider" />
          <div className="card-h"><div className="card-title"><span className="dot" />{t('audit_log')}</div><span className="pill">{api.audit.length}</span></div>
          <div style={{ maxHeight: 190, overflowY: 'auto' }}>
            {api.audit.slice(0, 40).map(a => (
              <div key={a.id} className="kv"><span>{a.action} — <span className="faint">{a.detail}</span></span><span>{fmtTime(a.ts, lang)}</span></div>
            ))}
            {!api.audit.length && <div className="faint small">لا عمليات مسجلة.</div>}
          </div>
          <div className="divider" />
          <button className="btn sm danger" onClick={() => setConfirmClear(true)}><Icon name="trash" size={12} /> {t('clear_all')}</button>
        </div>

        <div className="card">
          <div className="card-h"><div className="card-title"><span className="dot" />{t('plugins')}</div><span className="pill">{api.plugins.length}</span></div>
          <div className="side-list" style={{ marginBottom: 12 }}>
            {api.plugins.map(p => (
              <div key={p.id} className="note-chip">
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <strong style={{ fontSize: 12.5 }}>{p.name}</strong>
                  <span className="pill">{p.builtin ? 'مدمجة' : 'مثبّتة'}</span>
                </div>
                <div className="tiny faint" style={{ marginTop: 4 }}>{p.description || p.commands.map(c => c.title).join(' · ')}</div>
                <div className="row" style={{ marginTop: 6 }}>
                  {p.commands.map(c => (
                    <button key={c.id} className="btn sm" onClick={() => api.runCommand(p.id, c.id)}>{c.title}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <input ref={pluginFile} type="file" accept=".js,.txt" hidden onChange={async e => {
            const f = e.target.files?.[0];
            if (!f) return;
            const src = await f.text();
            try { await api.installPlugin(src, f.name); } catch (err: any) { api.toast('فشل التثبيت: ' + err.message, 'err'); }
            e.target.value = '';
          }} />
          <div className="row">
            <button className="btn sm" onClick={() => pluginFile.current?.click()}>تثبيت إضافة من ملف .js</button>
            <button className="btn sm ghost" onClick={() => setShowTemplate(true)}>قالب الإضافة</button>
          </div>
          <div className="field" style={{ marginTop: 12 }}>
            <label>أو الصق كود إضافة</label>
            <textarea className="textarea" style={{ minHeight: 90, fontFamily: 'var(--mono)', fontSize: 11.5 }} value={pluginSrc} onChange={e => setPluginSrc(e.target.value)} placeholder="return { id, name, commands: [...] }" />
          </div>
          <button className="btn sm" onClick={async () => {
            try { await api.installPlugin(pluginSrc, pluginName || 'inline'); setPluginSrc(''); } catch (err: any) { api.toast('فشل التثبيت: ' + err.message, 'err'); }
          }}>تشغيل الكود كإضافة</button>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-h"><div className="card-title"><span className="dot" />ما يعمل وما لا يعمل في هذه النسخة</div></div>
        <div className="grid g2">
          <div>
            <div className="tiny faint" style={{ marginBottom: 6 }}>يعمل فعلياً</div>
            <ul className="small muted" style={{ lineHeight: 1.9, paddingInlineStart: 18 }}>
              <li>استيراد PDF / DOCX / XLSX / PPTX / EPUB / HTML / CSV / MD / TXT وفهرسة نصها.</li>
              <li>بحث نصي كامل مع الصفحة والمقطع، وتطبيع عربي (تشكيل، أليف، تاء).</li>
              <li>ملاحظات ومشاريع ووسوم ومجموعات مرتبطة بالمستندات.</li>
              <li>مساعد يجيب من المصادر مع مراجع، أو يقول «لا توجد أدلة كافية».</li>
              <li>خريطة معرفة تفاعلية مع دمج التكرار وتحرير العلاقات.</li>
              <li>تصدير/استعادة حزمة موقّعة بالبصمة، مع تشفير اختياري.</li>
            </ul>
          </div>
          <div>
            <div className="tiny faint" style={{ marginBottom: 6 }}>قيود حقيقية</div>
            <ul className="small muted" style={{ lineHeight: 1.9, paddingInlineStart: 18 }}>
              <li>النسخة الويب تحفظ البيانات في متصفح هذا الجهاز (IndexedDB) — مسح بيانات المتصفح يمسح المكتبة، فصدّر نسخة.</li>
              <li>OCR للصور وتحويل الصوت لنص غير مضمّنين بعد.</li>
              <li>لا يوجد خادم سحابي؛ المزامنة بملفات وليست لحظية.</li>
              <li>تطبيقات Android/Windows/macOS غير مبنية هنا (الويب فقط في هذه المرحلة).</li>
            </ul>
          </div>
        </div>
      </div>

      {showTemplate && (
        <Modal title="قالب إضافة KIRA MIND" onClose={() => setShowTemplate(false)} wide footer={<button className="btn" onClick={() => setShowTemplate(false)}>{t('close')}</button>}>
          <pre className="mono small" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{PLUGIN_TEMPLATE}</pre>
        </Modal>
      )}

      {confirmClear && (
        <Modal title="حذف كل البيانات" onClose={() => setConfirmClear(false)} footer={
          <>
            <button className="btn ghost" onClick={() => setConfirmClear(false)}>{t('cancel')}</button>
            <button className="btn danger" onClick={async () => { await api.clearAllData(); setConfirmClear(false); }}>حذف نهائي</button>
          </>
        }>
          <p className="small">سيتم حذف كل المستندات والملاحظات والمشاريع والكيانات من هذا المتصفح. لا يمكن التراجع. صدّر نسخة أولاً لو تحتاجها.</p>
        </Modal>
      )}
    </div>
  );
}
