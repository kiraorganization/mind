import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as C from './lib/core';
import { SearchIndex } from './lib/search';
import { parseFile } from './lib/parsers';
import { extractFromDoc, buildGraph, findDuplicates, mergeEntities, suggestLinks } from './lib/graph';
import { answerLocally, answerWithProvider, ProviderConfig } from './lib/rag';
import { buildBundle, signBundle, verifyBundle, encryptBundle, decryptBundle, mergeRecords, bundleToFile } from './lib/backup';
import { builtinPlugins, loadPluginSource, PluginDef } from './lib/plugins';
import { makeT, Lang } from './i18n';
import { Api, View } from './api';
import { Icon, Modal } from './components';
import Dashboard from './views/Dashboard';
import Library from './views/Library';
import Reader from './views/Reader';
import SearchView from './views/SearchView';
import Assistant from './views/Assistant';
import GraphView from './views/GraphView';
import NotesView from './views/NotesView';
import ProjectsView from './views/ProjectsView';
import CollectionsView from './views/CollectionsView';
import SyncView from './views/SyncView';
import SettingsView from './views/SettingsView';

type Toast = { id: string; msg: string; kind: 'ok' | 'err' | '' };

const NAV: { v: View; key: string; icon: string }[] = [
  { v: 'dashboard', key: 'nav_dashboard', icon: 'dashboard' },
  { v: 'library', key: 'nav_library', icon: 'library' },
  { v: 'search', key: 'nav_search', icon: 'search' },
  { v: 'assistant', key: 'nav_assistant', icon: 'assistant' },
  { v: 'graph', key: 'nav_graph', icon: 'graph' },
  { v: 'notes', key: 'nav_notes', icon: 'notes' },
  { v: 'projects', key: 'nav_projects', icon: 'projects' },
  { v: 'collections', key: 'nav_collections', icon: 'collections' },
  { v: 'sync', key: 'nav_sync', icon: 'sync' },
  { v: 'settings', key: 'nav_settings', icon: 'settings' },
];

export default function App() {
  const [ready, setReady] = useState(false);
  const [lang, setLangState] = useState<Lang>('ar');
  const [theme, setThemeState] = useState<'dark' | 'light'>('dark');
  const [fontSize, setFontSizeState] = useState(15);
  const t = useMemo(() => makeT(lang), [lang]);

  const [docs, setDocs] = useState<C.Doc[]>([]);
  const [notes, setNotes] = useState<C.Note[]>([]);
  const [projects, setProjects] = useState<C.Project[]>([]);
  const [tags, setTags] = useState<C.Tag[]>([]);
  const [collections, setCollections] = useState<C.Collection[]>([]);
  const [entities, setEntities] = useState<C.Entity[]>([]);
  const [relations, setRelations] = useState<C.Relation[]>([]);
  const [msgs, setMsgs] = useState<C.Message[]>([]);
  const [audit, setAudit] = useState<C.AuditEntry[]>([]);
  const [syncEvents, setSyncEvents] = useState<C.SyncEvent[]>([]);
  const [plugins, setPlugins] = useState<PluginDef[]>(builtinPlugins);
  const [provider, setProviderState] = useState<ProviderConfig>({ enabled: false, baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: '' });
  const [lock, setLock] = useState<{ enabled: boolean; hash: string; salt: string } | null>(null);
  const [locked, setLocked] = useState(false);

  const [view, setView] = useState<View>('dashboard');
  const [currentDocId, setCurrentDocId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [importing, setImporting] = useState<{ name: string; status: string; msg: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [storage, setStorage] = useState({ used: 0, quota: 0 });
  const [deviceId] = useState(() => 'dev_' + C.uid('').slice(0, 8));

  const indexRef = useRef(new SearchIndex());
  const toast = useCallback((msg: string, kind: 'ok' | 'err' | '' = '') => {
    const id = C.uid('t');
    setToasts(prev => [...prev, { id, msg, kind }]);
    setTimeout(() => setToasts(prev => prev.filter(x => x.id !== id)), 4200);
  }, []);

  const logAudit = useCallback(async (action: string, detail: string) => {
    const entry: C.AuditEntry = { id: C.uid('a'), ts: Date.now(), action, detail };
    setAudit(prev => [entry, ...prev].slice(0, 300));
    await C.put('audit', entry);
  }, []);

  /* ---------- boot ---------- */
  useEffect(() => {
    (async () => {
      const [d, n, p, tg, col, ent, rel, m, au, sy, pl, cfg, lk] = await Promise.all([
        C.getAll<C.Doc>('docs'), C.getAll<C.Note>('notes'), C.getAll<C.Project>('projects'),
        C.getAll<C.Tag>('tags'), C.getAll<C.Collection>('collections'), C.getAll<C.Entity>('entities'),
        C.getAll<C.Relation>('relations'), C.getAll<C.Message>('msgs'), C.getAll<C.AuditEntry>('audit'),
        C.getAll<C.SyncEvent>('sync'), C.getAll<PluginDef>('kv'),
        C.kvGet<{ theme: 'dark' | 'light'; lang: Lang; fontSize: number }>('ui', { theme: 'dark', lang: 'ar', fontSize: 15 }),
        C.kvGet<{ enabled: boolean; hash: string; salt: string } | null>('lock', null),
      ]);
      setDocs(d); setNotes(n); setProjects(p); setTags(tg); setCollections(col);
      setEntities(ent); setRelations(rel); setMsgs(m.sort((a, b) => a.createdAt - b.createdAt));
      setAudit(au.sort((a, b) => b.ts - a.ts)); setSyncEvents(sy.sort((a, b) => b.ts - a.ts));
      setThemeState(cfg?.theme || 'dark'); setLangState(cfg?.lang || 'ar'); setFontSizeState(cfg?.fontSize || 15);
      const savedPlugins = await C.kvGet<PluginDef[]>('plugins', []);
      setPlugins([...builtinPlugins, ...(savedPlugins || [])]);
      const prov = await C.kvGet<ProviderConfig>('provider', { enabled: false, baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: '' });
      setProviderState(prov);
      setLock(lk);
      if (lk?.enabled) setLocked(true);

      const chunks = await C.getAll<C.Chunk>('chunks');
      indexRef.current.setDocs(d);
      indexRef.current.addChunks(chunks);

      if (navigator.storage?.estimate) {
        try {
          const est = await navigator.storage.estimate();
          setStorage({ used: est.usage || 0, quota: est.quota || 0 });
        } catch { /* ignore */ }
      }
      setReady(true);
    })().catch(e => { console.error(e); toast('تعذّر تحميل البيانات المحلية: ' + e.message, 'err'); setReady(true); });
  }, [toast]);

  useEffect(() => { document.documentElement.setAttribute('data-theme', theme); }, [theme]);
  useEffect(() => {
    document.documentElement.setAttribute('lang', lang);
    document.documentElement.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
  }, [lang]);
  useEffect(() => { document.documentElement.style.setProperty('--fs', fontSize + 'px'); }, [fontSize]);
  useEffect(() => { indexRef.current.setDocs(docs); }, [docs]);

  const persistUi = (patch: Partial<{ theme: 'dark' | 'light'; lang: Lang; fontSize: number }>) => {
    C.kvSet('ui', { theme, lang, fontSize, ...patch });
  };
  const setLang = (l: Lang) => { setLangState(l); persistUi({ lang: l }); };
  const setTheme = (v: 'dark' | 'light') => { setThemeState(v); persistUi({ theme: v }); };
  const setFontSize = (n: number) => { setFontSizeState(n); persistUi({ fontSize: n }); };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen(true); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const go = (v: View) => { setView(v); setSidebarOpen(false); };
  const openDoc = (id: string) => { setCurrentDocId(id); setView('reader'); setSidebarOpen(false); };
  const currentDoc = docs.find(d => d.id === currentDocId) || null;
  const chunksOf = useCallback((docId: string) => {
    return indexRef.current.chunksOf(docId).sort((a, b) => (a.page || 0) - (b.page || 0));
  }, []);

  /* ---------- documents ---------- */
  const importFiles = useCallback(async (files: File[]) => {
    for (const file of files) {
      setImporting({ name: file.name, status: 'parsing', msg: 'قراءة الملف…' });
      try {
        const buf = await file.arrayBuffer();
        const hash = await C.sha256Hex(buf);
        const dup = docs.find(d => d.sha256 === hash);
        if (dup) { toast(`«${file.name}» مكرر — موجود بالفعل باسم «${dup.title}».`, 'err'); continue; }
        const parsed = await parseFile(new File([buf], file.name, { type: file.type }));
        setImporting({ name: file.name, status: 'indexing', msg: 'تقسيم وفهرسة…' });
        const docId = C.uid('doc_');
        const pieces = C.chunkText(parsed.text || '', 900);
        const chunkRecords: C.Chunk[] = pieces.map((c, i) => ({
          id: C.uid('ch_'), docId, i, text: c.text, page: c.page, heading: c.heading,
        }));
        const doc: C.Doc = {
          id: docId, title: parsed.title || file.name, type: parsed.type, mime: file.type || 'application/octet-stream',
          size: file.size, sha256: hash, pages: parsed.pages || 1, text: parsed.text || '',
          chunkCount: chunkRecords.length, words: C.words(parsed.text || ''),
          tags: [], collectionIds: [], createdAt: Date.now(), updatedAt: Date.now(),
          status: 'ready', review: parsed.type === 'image' || parsed.type === 'other', source: 'file',
          error: parsed.note,
        };
        await C.put('docs', doc);
        await C.put('files', { id: docId, blob: file, name: file.name, type: file.type });
        await C.putMany('chunks', chunkRecords);
        indexRef.current.addChunks(chunkRecords);
        indexRef.current.setDocs([...docs, doc]);

        const ex = extractFromDoc(doc, chunkRecords.map(c => c.text), entities);
        const nextEntities = entities.map(e => ({ ...e }));
        for (const link of ex.links) {
          let ent = nextEntities.find(e => e.id === link.entityId);
          if (!ent) { ent = ex.entities.find(e => e.id === link.entityId)!; nextEntities.push({ ...ent, docIds: [docId] }); continue; }
          if (!ent.docIds.includes(docId)) ent.docIds = [...ent.docIds, docId];
        }
        const freshRels = ex.relations.filter(r => !relations.some(x => (x.from === r.from && x.to === r.to) || (x.from === r.to && x.to === r.from)));
        if (nextEntities.length) { await C.putMany('entities', nextEntities); setEntities(nextEntities); }
        if (freshRels.length) { await C.putMany('relations', freshRels); setRelations(prev => [...prev, ...freshRels]); }

        setDocs(prev => [...prev, doc]);
        await logAudit('استيراد', `${file.name} → ${chunkRecords.length} مقطع`);
        toast(`تم استيراد «${doc.title}» (${chunkRecords.length} مقطع).`, 'ok');
        if (parsed.note) toast(parsed.note, '');
      } catch (e: any) {
        console.error(e);
        toast(`فشل استيراد «${file.name}»: ${e?.message || e}`, 'err');
        await logAudit('فشل استيراد', `${file.name}: ${e?.message || e}`);
      }
    }
    setImporting(null);
  }, [docs, entities, relations, logAudit, toast]);

  const deleteDoc = useCallback(async (id: string) => {
    const doc = docs.find(d => d.id === id);
    await C.del('docs', id); await C.del('files', id);
    const chs = await C.byIndex<C.Chunk>('chunks', 'docId', id);
    await C.delMany('chunks', chs.map(c => c.id));
    indexRef.current.removeDoc(id);
    setDocs(prev => prev.filter(d => d.id !== id));
    setEntities(prev => prev.map(e => ({ ...e, docIds: e.docIds.filter(x => x !== id) })).filter(e => e.docIds.length || e.noteIds.length || !e.auto));
    setRelations(prev => prev.filter(r => r.docId !== id));
    if (currentDocId === id) { setCurrentDocId(null); setView('library'); }
    await logAudit('حذف مستند', doc?.title || id);
    toast('تم حذف المستند من الجهاز.', 'ok');
  }, [docs, currentDocId, logAudit, toast]);

  const updateDoc = useCallback(async (id: string, patch: Partial<C.Doc>) => {
    const doc = docs.find(d => d.id === id);
    if (!doc) return;
    const next = { ...doc, ...patch, updatedAt: Date.now() };
    await C.put('docs', next);
    setDocs(prev => prev.map(d => (d.id === id ? next : d)));
  }, [docs]);

  /* ---------- notes ---------- */
  const saveNote = useCallback(async (n: Partial<C.Note> & { title: string; body: string }) => {
    const note: C.Note = {
      id: n.id || C.uid('note_'), title: n.title, body: n.body, tags: n.tags || [],
      docIds: n.docIds || [], projectId: n.projectId, createdAt: n.createdAt || Date.now(), updatedAt: Date.now(),
    };
    await C.put('notes', note);
    setNotes(prev => { const i = prev.findIndex(x => x.id === note.id); return i >= 0 ? prev.map(x => (x.id === note.id ? note : x)) : [note, ...prev]; });
    await logAudit('حفظ ملاحظة', note.title);
    return note;
  }, [logAudit]);

  const deleteNote = useCallback(async (id: string) => {
    await C.del('notes', id);
    setNotes(prev => prev.filter(n => n.id !== id));
    setEntities(prev => prev.map(e => ({ ...e, noteIds: e.noteIds.filter(x => x !== id) })));
  }, []);

  /* ---------- projects / tags / collections ---------- */
  const saveProject = useCallback(async (p: Partial<C.Project> & { name: string }) => {
    const proj: C.Project = {
      id: p.id || C.uid('prj_'), name: p.name, description: p.description || '',
      status: p.status || 'active', createdAt: p.createdAt || Date.now(), updatedAt: Date.now(),
    };
    await C.put('projects', proj);
    setProjects(prev => { const i = prev.findIndex(x => x.id === proj.id); return i >= 0 ? prev.map(x => (x.id === proj.id ? proj : x)) : [proj, ...prev]; });
    await logAudit('حفظ مشروع', proj.name);
  }, [logAudit]);

  const deleteProject = useCallback(async (id: string) => {
    await C.del('projects', id);
    setProjects(prev => prev.filter(p => p.id !== id));
    setDocs(prev => prev.map(d => (d.projectId === id ? { ...d, projectId: undefined } : d)));
  }, []);

  const saveCollection = useCallback(async (name: string) => {
    const col: C.Collection = { id: C.uid('col_'), name, createdAt: Date.now() };
    await C.put('collections', col);
    setCollections(prev => [...prev, col]);
  }, []);

  const deleteCollection = useCallback(async (id: string) => {
    await C.del('collections', id);
    setCollections(prev => prev.filter(c => c.id !== id));
  }, []);

  const addTag = useCallback(async (name: string) => {
    const clean = name.trim();
    if (!clean || tags.some(t2 => t2.name === clean)) return;
    const tag: C.Tag = { id: C.uid('tag_'), name: clean };
    await C.put('tags', tag);
    setTags(prev => [...prev, tag]);
  }, [tags]);

  const removeTag = useCallback(async (id: string) => {
    const tag = tags.find(t2 => t2.id === id);
    await C.del('tags', id);
    setTags(prev => prev.filter(t2 => t2.id !== id));
    if (tag) {
      setDocs(prev => prev.map(d => ({ ...d, tags: d.tags.filter(x => x !== tag.name) })));
      const all = await C.getAll<C.Doc>('docs');
      await C.putMany('docs', all.map(d => ({ ...d, tags: d.tags.filter(x => x !== tag.name) })));
    }
  }, [tags]);

  const toggleDocTag = useCallback(async (docId: string, tagName: string) => {
    const doc = docs.find(d => d.id === docId);
    if (!doc) return;
    const has = doc.tags.includes(tagName);
    const nextTags = has ? doc.tags.filter(x => x !== tagName) : [...doc.tags, tagName];
    const next = { ...doc, tags: nextTags, updatedAt: Date.now() };
    await C.put('docs', next);
    setDocs(prev => prev.map(d => (d.id === docId ? next : d)));
    if (!has) await addTag(tagName);
  }, [docs, addTag]);

  const assignDocProject = useCallback(async (docId: string, projectId: string | undefined) => {
    const doc = docs.find(d => d.id === docId);
    if (!doc) return;
    const next = { ...doc, projectId, updatedAt: Date.now() };
    await C.put('docs', next);
    setDocs(prev => prev.map(d => (d.id === docId ? next : d)));
  }, [docs]);

  /* ---------- knowledge graph ---------- */
  const saveEntity = useCallback(async (e: Partial<C.Entity> & { name: string }) => {
    const ent: C.Entity = {
      id: e.id || C.uid('ent_'), name: e.name, norm: C.normWord(e.name), type: e.type || 'concept',
      definition: e.definition || '', docIds: e.docIds || [], noteIds: e.noteIds || [], auto: e.auto ?? false,
      createdAt: e.createdAt || Date.now(),
    };
    await C.put('entities', ent);
    setEntities(prev => { const i = prev.findIndex(x => x.id === ent.id); return i >= 0 ? prev.map(x => (x.id === ent.id ? ent : x)) : [...prev, ent]; });
    await logAudit('حفظ كيان', ent.name);
  }, [logAudit]);

  const deleteEntity = useCallback(async (id: string) => {
    await C.del('entities', id);
    setEntities(prev => prev.filter(e => e.id !== id));
    setRelations(prev => prev.filter(r => r.from !== id && r.to !== id));
  }, []);

  const mergeEntity = useCallback(async (keepId: string, dropId: string) => {
    const keep = entities.find(e => e.id === keepId), drop = entities.find(e => e.id === dropId);
    if (!keep || !drop) return;
    const res = mergeEntities(keep, drop, relations);
    await C.put('entities', res.entity);
    await C.del('entities', dropId);
    await C.delMany('relations', relations.filter(r => r.from === dropId || r.to === dropId).map(r => r.id));
    await C.putMany('relations', res.relations);
    setEntities(prev => prev.filter(e => e.id !== dropId).map(e => (e.id === keepId ? res.entity : e)));
    setRelations(res.relations);
    await logAudit('دمج كيانات', `${drop.name} → ${keep.name}`);
    toast(`تم دمج «${drop.name}» في «${keep.name}».`, 'ok');
  }, [entities, relations, logAudit, toast]);

  const addRelation = useCallback(async (from: string, to: string, type: C.Relation['type']) => {
    const rel: C.Relation = { id: C.uid('rel_'), from, to, type, source: 'manual', createdAt: Date.now() };
    await C.put('relations', rel);
    setRelations(prev => [...prev, rel]);
  }, []);

  const deleteRelation = useCallback(async (id: string) => {
    await C.del('relations', id);
    setRelations(prev => prev.filter(r => r.id !== id));
  }, []);

  /* ---------- assistant ---------- */
  const ask = useCallback(async (q: string) => {
    const question = q.trim();
    if (!question || asking) return;
    setAsking(true);
    const userMsg: C.Message = { id: C.uid('m'), convId: 'main', role: 'user', text: question, createdAt: Date.now() };
    await C.put('msgs', userMsg);
    setMsgs(prev => [...prev, userMsg]);
    try {
      const hits = indexRef.current.search(question, { limit: 8 });
      let result;
      let providerError = '';
      if (provider.enabled && provider.apiKey.trim()) {
        try {
          result = await answerWithProvider(provider, question, hits);
        } catch (e: any) {
          providerError = e?.message || String(e);
          result = answerLocally(indexRef.current, question, docs);
        }
      } else {
        result = answerLocally(indexRef.current, question, docs);
      }
      const aMsg: C.Message = {
        id: C.uid('m'), convId: 'main', role: 'assistant', text: result.text,
        citations: result.citations, kind: result.kind, createdAt: Date.now(),
      };
      await C.put('msgs', aMsg);
      setMsgs(prev => [...prev, aMsg]);
      if (providerError) toast('المزوّد الخارجي فشل، استخدمت المحرك المحلي: ' + providerError, 'err');
      await logAudit('سؤال للمساعد', question.slice(0, 80));
    } finally {
      setAsking(false);
    }
  }, [asking, provider, docs, logAudit, toast]);

  const clearChat = useCallback(async () => {
    const all = await C.getAll<C.Message>('msgs');
    await C.delMany('msgs', all.map(m => m.id));
    setMsgs([]);
    toast('تم مسح المحادثة (المستندات لم تُمس).', 'ok');
  }, [toast]);

  const setProvider = useCallback(async (p: ProviderConfig) => {
    setProviderState(p);
    await C.kvSet('provider', p);
    await logAudit('إعدادات المزوّد', p.enabled ? `${p.model} — ${p.baseUrl}` : 'متوقف');
  }, [logAudit]);

  /* ---------- backup / restore ---------- */
  const exportBundle = useCallback(async (encrypt: boolean, passphrase?: string) => {
    const data = {
      docs, notes, projects, tags, collections, entities, relations,
    };
    const unsigned = buildBundle(deviceId, data);
    const bundle = await signBundle(unsigned);
    const stamp = new Date().toISOString().slice(0, 10);
    if (encrypt && passphrase) {
      const enc = await encryptBundle(bundle, passphrase);
      bundleToFile(enc, `kira-mind-${stamp}.kmenc.json`);
    } else {
      bundleToFile(bundle, `kira-mind-${stamp}.kmbundle.json`);
    }
    const ev: C.SyncEvent = {
      id: C.uid('sy'), ts: Date.now(), kind: 'تصدير حزمة',
      detail: `${bundle.counts.docs || 0} مستند · ${bundle.counts.notes || 0} ملاحظة · ${encrypt ? 'مشفّرة' : 'غير مشفّرة'}`,
      verified: true,
    };
    await C.put('sync', ev);
    setSyncEvents(prev => [ev, ...prev]);
    await logAudit('تصدير نسخة', `${bundle.counts.docs} مستند، بصمة ${bundle.checksum.slice(0, 12)}…`);
    return { name: `kira-mind-${stamp}`, checksum: bundle.checksum };
  }, [docs, notes, projects, tags, collections, entities, relations, deviceId, logAudit]);

  const importBundle = useCallback(async (file: File, passphrase?: string) => {
    const raw = await file.text();
    let parsed: any = JSON.parse(raw);
    if (parsed?.format === 'kira-mind-encrypted') {
      if (!passphrase) throw new Error('هذه الحزمة مشفّرة — أدخل كلمة المرور.');
      parsed = await decryptBundle(parsed, passphrase);
    }
    const check = await verifyBundle(parsed);
    if (!check.ok) {
      const ev: C.SyncEvent = { id: C.uid('sy'), ts: Date.now(), kind: 'استيراد حزمة', detail: 'فشل التحقق: ' + check.reason, verified: false };
      await C.put('sync', ev); setSyncEvents(prev => [ev, ...prev]);
      throw new Error(check.reason || 'فشل التحقق');
    }
    const d = parsed.data;
    const md = mergeRecords(docs, d.docs || [], 'مستندات');
    const mn = mergeRecords(notes, d.notes || [], 'ملاحظات');
    const mp = mergeRecords(projects, d.projects || [], 'مشاريع');
    const mt = mergeRecords(tags, d.tags || [], 'وسوم');
    const mc = mergeRecords(collections, d.collections || [], 'مجموعات');
    const me = mergeRecords(entities, d.entities || [], 'كيانات');
    const mr = mergeRecords(relations, d.relations || [], 'علاقات');
    await C.putMany('docs', md.next); await C.putMany('notes', mn.next);
    await C.putMany('projects', mp.next); await C.putMany('tags', mt.next);
    await C.putMany('collections', mc.next); await C.putMany('entities', me.next);
    await C.putMany('relations', mr.next);
    setDocs(md.next); setNotes(mn.next); setProjects(mp.next); setTags(mt.next);
    setCollections(mc.next); setEntities(me.next); setRelations(mr.next);
    // re-index any document text that arrived with the bundle
    indexRef.current.setDocs(md.next);
    const allChunks = await C.getAll<C.Chunk>('chunks');
    const have = new Set(allChunks.map(c => c.docId));
    const newChunks: C.Chunk[] = [];
    for (const doc of md.next) {
      if (have.has(doc.id) || !doc.text) continue;
      const pieces = C.chunkText(doc.text, 900).map((c, i) => ({ id: C.uid('ch_'), docId: doc.id, i, text: c.text, page: c.page, heading: c.heading }));
      newChunks.push(...pieces);
    }
    if (newChunks.length) { await C.putMany('chunks', newChunks); indexRef.current.addChunks(newChunks); }
    const conflicts = md.conflicts.length + mn.conflicts.length + mp.conflicts.length + me.conflicts.length;
    const ev: C.SyncEvent = {
      id: C.uid('sy'), ts: Date.now(), kind: 'استيراد حزمة',
      detail: `+${md.added + mn.added + mp.added} جديد · ${md.updated + mn.updated + mp.updated} محدّث · ${conflicts} تعارض (بقي المحلي) · بصمة ${String(parsed.checksum).slice(0, 12)}…`,
      verified: true,
    };
    await C.put('sync', ev); setSyncEvents(prev => [ev, ...prev]);
    await logAudit('استيراد نسخة', ev.detail);
    return { added: md.added + mn.added + mp.added, updated: md.updated + mn.updated + mp.updated, conflicts, checksum: parsed.checksum };
  }, [docs, notes, projects, tags, collections, entities, relations, logAudit]);

  /* ---------- plugins ---------- */
  const installPlugin = useCallback(async (src: string, fileName: string) => {
    const def = loadPluginSource(src);
    const stored = await C.kvGet<PluginDef[]>('plugins', []);
    const clean = stored.filter(p => p.id !== def.id);
    await C.kvSet('plugins', [...clean, { ...def, commands: def.commands }]);
    setPlugins([...builtinPlugins, ...clean, def]);
    await logAudit('تثبيت إضافة', `${def.name} (${fileName})`);
    toast(`تم تثبيت الإضافة «${def.name}» — ${def.commands.length} أمر.`, 'ok');
    return def;
  }, [logAudit, toast]);

  const runCommand = useCallback(async (pluginId: string, cmdId: string) => {
    const plugin = plugins.find(p => p.id === pluginId);
    const cmd = plugin?.commands.find(c => c.id === cmdId);
    if (!cmd) return;
    const ctx = {
      docs, notes, currentDoc,
      addNote: async (title: string, body: string, tags2?: string[]) => { await saveNote({ title, body, tags: tags2 || [] }); },
      toast,
      download: (filename: string, content: string) => {
        const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 3000);
      },
    };
    try {
      const res = await cmd.run(ctx);
      if (typeof res === 'string') toast(res, 'ok');
      await logAudit('تشغيل أمر إضافة', `${plugin.name} / ${cmd.title}`);
    } catch (e: any) {
      toast('فشل الأمر: ' + (e?.message || e), 'err');
    }
  }, [plugins, docs, notes, currentDoc, saveNote, toast, logAudit]);

  /* ---------- security ---------- */
  const setLockPassphrase = useCallback(async (p: string | null) => {
    if (!p) {
      await C.kvSet('lock', null);
      setLock(null); setLocked(false);
      await logAudit('إلغاء القفل', 'تم إيقاف قفل كلمة المرور');
      return;
    }
    const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    const hash = await C.sha256Hex(salt + ':' + p);
    const rec = { enabled: true, hash, salt };
    await C.kvSet('lock', rec);
    setLock(rec); setLocked(false);
    await logAudit('تعيين قفل', 'تم تعيين قفل بكلمة مرور');
  }, [logAudit]);

  const lockNow = useCallback(() => { if (lock?.enabled) setLocked(true); }, [lock]);

  const clearAllData = useCallback(async () => {
    for (const s of ['docs', 'files', 'chunks', 'notes', 'projects', 'tags', 'collections', 'entities', 'relations', 'msgs', 'sync', 'audit'] as C.StoreName[]) {
      await C.clearStore(s);
    }
    setDocs([]); setNotes([]); setProjects([]); setTags([]); setCollections([]);
    setEntities([]); setRelations([]); setMsgs([]); setAudit([]); setSyncEvents([]);
    indexRef.current = new SearchIndex();
    toast('تم حذف كل البيانات المحلية.', 'ok');
  }, [toast]);

  const seedDemo = useCallback(async () => {
    const now = Date.now();
    const samples: { name: string; text: string; type: C.DocType }[] = [
      {
        name: 'مقدمة في التيار المتردد',
        type: 'md',
        text: `# الكهرباء والتيار المتردد\n\nنيكولا تسلا عمل على نظام التيار المتردد، وهو النظام الذي انتصر في حرب التيارات على تيار توماس إديسون المستمر. التيار المتردد يمكن نقله لمسافات طويلة بكفاءة أعلى عبر محولات كهربائية.\n\nالمحول الكهربائي يرفع الجهد قبل النقل ويخفضه قبل الاستخدام المنزلي، وهذا ما يجعل النقل الاقتصادي ممكناً. نظام تسلا متعدد الأطوار يعتمد على ثلاث موجات متزاحمة بمقدار 120 درجة.\n\nالتيار المتردد هو الأساس الذي قامت عليه شبكات الكهرباء الحديثة في العالم كله.`,
      },
      {
        name: 'ملاحظات عن الذكاء الاصطناعي المحلي',
        type: 'md',
        text: `# الذكاء الاصطناعي المحلي\n\nالذكاء الاصطناعي المحلي يعني تشغيل النماذج على جهاز المستخدم بدلاً من خوادم بعيدة. الفائدة الأساسية هي الخصوصية: البيانات لا تترك الجهاز.\n\nالتكلفة تنخفض لأن المستخدم لا يدفع مقابل API لكل طلب. لكن جودة النموذج المحلي أقل من النماذج السحابية الكبيرة، والجهاز الضعيف يكون بطيئاً.\n\nاسترجاع المعلومات من المستندات (RAG) يسمح للنموذج بالإجابة من مصادر المستخدم بدلاً من الاعتماد على ذاكرته. الإجابة يجب أن تحمل رقم المصدر والصفحة حتى يستطيع المستخدم التحقق.`,
      },
      {
        name: 'خطة مشروع KIRA Universe',
        type: 'md',
        text: `# خطة KIRA Universe\n\nالمشروع يجمع المانهوا والفيديو والرسومات في موقع واحد. الهدف: منتج عالمي بلا تكلفة استضافة كبيرة.\n\nالمشكلة الأكبر هي التخزين وتحديث الفصول. الحل المقترح: تخزين محلي أولاً ثم مزامنة اختيارية، وتجنب نسخ الملفات المكررة باستخدام بصمة SHA-256.\n\nالمرحلة الأولى: مكتبة محلية وبحث نصي. المرحلة الثانية: مساعد ذكي بخريطة معرفة. المرحلة الثالثة: مزامنة بين الأجهزة.`,
      },
    ];
    for (const s of samples) {
      const docId = C.uid('doc_');
      const pieces = C.chunkText(s.text, 900).map((c, i) => ({ id: C.uid('ch_'), docId, i, text: c.text, page: c.page, heading: c.heading }));
      const doc: C.Doc = {
        id: docId, title: s.name, type: s.type, mime: 'text/markdown', size: s.text.length,
        sha256: await C.sha256Hex(s.text), pages: 1, text: s.text, chunkCount: pieces.length,
        words: C.words(s.text), tags: [], collectionIds: [], createdAt: now, updatedAt: now,
        status: 'ready', source: 'demo',
      };
      await C.put('docs', doc);
      await C.putMany('chunks', pieces);
      indexRef.current.addChunks(pieces);
      setDocs(prev => [...prev, doc]);
      const ex = extractFromDoc(doc, pieces.map(c => c.text), entities);
      for (const e of ex.entities) { await C.put('entities', e); }
      for (const r of ex.relations) { await C.put('relations', r); }
      setEntities(prev => { const map = new Map(prev.map(e => [e.id, e])); for (const e of ex.entities) map.set(e.id, e); return Array.from(map.values()); });
      setRelations(prev => [...prev, ...ex.relations]);
    }
    const note = await saveNote({
      title: 'أفكار للجلسة القادمة',
      body: 'مراجعة خطة KIRA Universe، ومقارنة التيار المتردد بالتيار المستمر في المستند المستورد.\n\n- تجربة المساعد الذكي على المستندات\n- إضافة وسوم للمشروع',
      tags: ['أفكار'],
    });
    await saveProject({ name: 'KIRA Universe', description: 'موقع أعمال كيرا: مانهوا، فيديو، رسومات.', status: 'active' });
    toast(`تم تحميل بيانات تجريبية: 3 مستندات + ملاحظة (${note.title}).`, 'ok');
    await logAudit('بيانات تجريبية', '3 مستندات وملاحظة ومشروع');
  }, [entities, saveNote, saveProject, toast, logAudit]);

  /* ---------- render ---------- */
  const [searchQuery, setSearchQuery] = useState('');
  const [unlockInput, setUnlockInput] = useState('');
  const [unlockErr, setUnlockErr] = useState('');

  const api: Api = {
    t, lang, setLang, theme, setTheme, fontSize, setFontSize,
    docs, notes, projects, tags, collections, entities, relations, msgs, audit,
    index: indexRef.current, chunksOf,
    view, go, openDoc, currentDoc, setCurrentDocId,
    importFiles, deleteDoc, updateDoc, saveNote, deleteNote,
    saveProject, deleteProject, saveCollection, deleteCollection,
    addTag, removeTag, toggleDocTag, assignDocProject,
    saveEntity, deleteEntity, mergeEntity, addRelation, deleteRelation,
    ask, asking, clearChat, provider, setProvider,
    exportBundle, importBundle, syncEvents, deviceId,
    plugins, installPlugin, runCommand, toast,
    lock: lock ? { enabled: lock.enabled } : null, setLockPassphrase, lockNow, clearAllData,
    importing, seedDemo, storage, paletteOpen, setPaletteOpen,
  };

  const totalWords = docs.reduce((a, d) => a + d.words, 0);
  const usedPct = storage.quota ? Math.min(100, (storage.used / storage.quota) * 100) : 0;

  if (!ready) {
    return (
      <div className="lock-screen">
        <div className="lock-card">
          <div className="brand-mark" style={{ width: 52, height: 52, margin: '0 auto 16px', borderRadius: 16, fontSize: 20 }}>K</div>
          <div style={{ fontWeight: 700, letterSpacing: '.2em', fontSize: 15 }}>KIRA MIND</div>
          <div className="muted small" style={{ marginTop: 10 }}><span className="spin" /> {t('loading')}</div>
        </div>
      </div>
    );
  }

  if (locked && lock?.enabled) {
    return (
      <div className="lock-screen">
        <div className="lock-card card">
          <div className="brand-mark" style={{ width: 44, height: 44, margin: '0 auto 14px', borderRadius: 14 }}>K</div>
          <div style={{ fontWeight: 650, marginBottom: 6 }}>KIRA MIND مقفول</div>
          <div className="faint small" style={{ marginBottom: 16 }}>أدخل كلمة المرور لفتح مكتبتك المحلية.</div>
          <form onSubmit={async e => {
            e.preventDefault();
            if (!lock) return;
            const h = await C.sha256Hex(lock.salt + ':' + unlockInput);
            if (h === lock.hash) { setLocked(false); setUnlockInput(''); setUnlockErr(''); }
            else setUnlockErr('كلمة المرور غير صحيحة.');
          }}>
            <input className="input" type="password" autoFocus value={unlockInput} onChange={e => setUnlockInput(e.target.value)} placeholder="كلمة المرور" style={{ marginBottom: 10 }} />
            {unlockErr && <div className="small" style={{ color: 'var(--red)', marginBottom: 10 }}>{unlockErr}</div>}
            <button className="btn primary" style={{ width: '100%' }} type="submit">{t('unlock')}</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className={'shell' + (sidebarOpen ? ' mobile-open' : '')}>
      <aside className={'sidebar' + (sidebarOpen ? ' open' : '')} aria-label="navigation">
        <div className="brand">
          <div className="brand-mark">K</div>
          <div>
            <div className="brand-name">KIRA MIND</div>
            <div className="brand-sub">{t('appTag')}</div>
          </div>
        </div>
        <div className="nav-group">{t('nav_main')}</div>
        {NAV.slice(0, 5).map(n => (
          <button key={n.v} className={'nav-item' + (view === n.v || (n.v === 'library' && view === 'reader') ? ' active' : '')} onClick={() => go(n.v)}>
            <span className="ico"><Icon name={n.icon} /></span>
            <span className="label">{t(n.key)}</span>
            {n.v === 'library' && docs.length > 0 && <span className="badge">{docs.length}</span>}
          </button>
        ))}
        <div className="nav-group">{t('nav_data')}</div>
        {NAV.slice(5).map(n => (
          <button key={n.v} className={'nav-item' + (view === n.v ? ' active' : '')} onClick={() => go(n.v)}>
            <span className="ico"><Icon name={n.icon} /></span>
            <span className="label">{t(n.key)}</span>
          </button>
        ))}
        <div className="sidebar-foot">
          <div className="storage-line">
            {C.fmtBytes(storage.used)} / {storage.quota ? C.fmtBytes(storage.quota) : '—'}
          </div>
          <div className="storage-bar"><i style={{ width: usedPct + '%' }} /></div>
          <div className="storage-line">{docs.length} {t('docs')} · {totalWords.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en')} {t('words')}</div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="icon-btn mobile-bar" onClick={() => setSidebarOpen(s => !s)} aria-label="menu"><Icon name="menu" /></button>
          <div className="searchbox">
            <Icon name="search" size={15} style={{ color: 'var(--text-faint)' }} />
            <input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { go('search'); } }}
              placeholder={t('search_ph')}
              aria-label={t('search_ph')}
            />
            <kbd>Ctrl K</kbd>
          </div>
          <button className="icon-btn" onClick={() => setPaletteOpen(true)} aria-label="command palette" title="Command palette"><Icon name="plus" size={15} /></button>
          <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="theme">
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={15} />
          </button>
          <button className="icon-btn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label="language" style={{ fontSize: 11, fontWeight: 700 }}>
            {lang === 'ar' ? 'EN' : 'ع'}
          </button>
        </header>

        <div className="content">
          {view === 'dashboard' && <Dashboard api={api} />}
          {view === 'library' && <Library api={api} />}
          {view === 'reader' && <Reader api={api} />}
          {view === 'search' && <SearchView api={api} query={searchQuery} setQuery={setSearchQuery} />}
          {view === 'assistant' && <Assistant api={api} />}
          {view === 'graph' && <GraphView api={api} />}
          {view === 'notes' && <NotesView api={api} />}
          {view === 'projects' && <ProjectsView api={api} />}
          {view === 'collections' && <CollectionsView api={api} />}
          {view === 'sync' && <SyncView api={api} />}
          {view === 'settings' && <SettingsView api={api} />}
        </div>
      </div>

      {importing && (
        <div className="toast-wrap">
          <div className="toast"><span className="spin" /> {importing.name} — {importing.msg}</div>
        </div>
      )}
      <div className="toast-wrap" aria-live="polite">
        {toasts.map(x => <div key={x.id} className={'toast ' + x.kind}>{x.msg}</div>)}
      </div>

      {paletteOpen && <Palette api={api} onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}

function Palette({ api, onClose }: { api: Api; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  type Item = { id: string; label: string; hint: string; run: () => void };
  const items: Item[] = [
    ...NAV.map(n => ({ id: 'nav-' + n.v, label: api.t(n.key), hint: 'انتقال', run: () => { api.go(n.v); onClose(); } })),
    { id: 'act-import', label: api.t('import_files'), hint: 'استيراد', run: () => { fileRef.current?.click(); onClose(); } },
    { id: 'act-note', label: api.t('new_note'), hint: 'ملاحظة', run: () => { api.go('notes'); onClose(); } },
    { id: 'act-project', label: api.t('new_project'), hint: 'مشروع', run: () => { api.go('projects'); onClose(); } },
    { id: 'act-ask', label: api.t('nav_assistant'), hint: 'اسأل مكتبتك', run: () => { api.go('assistant'); onClose(); } },
    { id: 'act-lock', label: api.t('lock_now'), hint: 'أمان', run: () => { api.lockNow(); onClose(); } },
    ...api.plugins.flatMap(p => p.commands.map(c => ({
      id: 'cmd-' + p.id + '-' + c.id, label: c.title, hint: p.name,
      run: () => { api.runCommand(p.id, c.id); onClose(); },
    }))),
    ...api.docs.slice(0, 40).map(d => ({ id: 'doc-' + d.id, label: d.title, hint: d.type.toUpperCase(), run: () => { api.openDoc(d.id); onClose(); } })),
  ];
  const filtered = items.filter(i => !q || i.label.toLowerCase().includes(q.toLowerCase()) || i.hint.toLowerCase().includes(q.toLowerCase()));
  const visible = filtered.slice(0, 12);

  return (
    <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-label="command palette">
        <input
          className="palette-input"
          autoFocus
          value={q}
          placeholder="اكتب أمراً أو اسم مستند…"
          onChange={e => { setQ(e.target.value); setSel(0); }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(visible.length - 1, s + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(0, s - 1)); }
            else if (e.key === 'Enter') { e.preventDefault(); visible[sel]?.run(); }
            else if (e.key === 'Escape') onClose();
          }}
        />
        <div className="palette-list">
          {visible.map((it, i) => (
            <div key={it.id} className={'palette-item' + (i === sel ? ' sel' : '')} onMouseEnter={() => setSel(i)} onClick={it.run}>
              <span>{it.label}</span>
              <span className="hint">{it.hint}</span>
            </div>
          ))}
          {!visible.length && <div className="empty">لا شيء مطابق</div>}
        </div>
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={e => { const f = Array.from(e.target.files || []); if (f.length) api.importFiles(f); e.target.value = ''; }}
        />
      </div>
    </div>
  );
}
