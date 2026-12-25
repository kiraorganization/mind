/* KIRA MIND — localization (Arabic default, English) */
export type Lang = 'ar' | 'en';

const dict: Record<string, [string, string]> = {
  appName: ['KIRA MIND', 'KIRA MIND'],
  appTag: ['العقل الرقمي', 'Digital Mind'],
  tagline: ['كل ما تعرفه، في مكان واحد، مترابط وقابل للاستخدام.', 'Everything you know, in one place, connected and usable.'],

  nav_main: ['الرئيسية', 'Workspace'],
  nav_dashboard: ['لوحة التحكم', 'Dashboard'],
  nav_library: ['مكتبتي', 'My Library'],
  nav_search: ['البحث الذكي', 'Smart Search'],
  nav_assistant: ['المساعد الذكي', 'AI Assistant'],
  nav_graph: ['خريطة المعرفة', 'Knowledge Graph'],
  nav_notes: ['الملاحظات', 'Notes'],
  nav_projects: ['المشاريع', 'Projects'],
  nav_collections: ['الوسوم والمجموعات', 'Tags & Collections'],
  nav_data: ['البيانات', 'Data'],
  nav_sync: ['مركز المزامنة', 'Sync Center'],
  nav_settings: ['الإعدادات', 'Settings'],

  search_ph: ['ابحث في كل معرفتك…', 'Search everything you know…'],
  import_files: ['استيراد ملفات', 'Import files'],
  new_note: ['ملاحظة جديدة', 'New note'],
  new_project: ['مشروع جديد', 'New project'],

  dash_title: ['لوحة التحكم', 'Dashboard'],
  dash_sub: ['نظرة كاملة على مكتبتك: آخر الملفات، الملاحظات، المشاريع، وما يحتاج مراجعة.', 'A full view of your library: recent files, notes, projects and what needs review.'],
  recent_docs: ['أحدث الملفات', 'Recent files'],
  recent_notes: ['أحدث الملاحظات', 'Recent notes'],
  active_projects: ['مشاريع نشطة', 'Active projects'],
  library_stats: ['إحصائيات المكتبة', 'Library stats'],
  needs_review: ['يحتاج مراجعة', 'Needs review'],
  link_suggestions: ['اقتراحات ربط', 'Link suggestions'],
  storage_sync: ['التخزين والمزامنة', 'Storage & sync'],
  ask_placeholder: ['اسأل عن محتوى مستنداتك…', 'Ask about your documents…'],
  ask: ['اسأل', 'Ask'],

  docs: ['مستند', 'documents'],
  notes: ['ملاحظة', 'notes'],
  projects: ['مشروع', 'projects'],
  chunks: ['مقطع', 'chunks'],
  words: ['كلمة', 'words'],
  pages: ['صفحة', 'pages'],

  empty_library: ['مكتبتك فارغة بعد', 'Your library is empty'],
  empty_library_sub: ['استورد PDF أو Word أو Markdown أو Excel أو EPUB — كل شيء يبقى على جهازك.', 'Import PDF, Word, Markdown, Excel or EPUB — everything stays on your device.'],
  demo_data: ['جرّب ببيانات تجريبية', 'Load demo data'],

  search_title: ['البحث الذكي', 'Smart Search'],
  search_sub: ['بحث نصي كامل داخل كل مستنداتك، مع الموقع والصفحة والوسوم.', 'Full-text search across all your documents, with location, page and tags.'],
  no_results: ['لا نتائج مطابقة.', 'No matching results.'],

  reader: ['القارئ', 'Reader'],
  in_doc_search: ['ابحث داخل المستند…', 'Search inside document…'],
  open_doc: ['فتح', 'Open'],

  graph_title: ['خريطة المعرفة', 'Knowledge Graph'],
  graph_sub: ['المفاهيم والمستندات والملاحظات كشبكة واحدة — اضغط أي عنصر لرؤية علاقاته.', 'Concepts, documents and notes as one network — click any node to see its relations.'],

  assistant_title: ['المساعد الذكي', 'AI Assistant'],
  assistant_sub: ['يجيب من مستنداتك فقط، مع مراجع وأرقام صفحات. لا يخترع مصادر.', 'Answers only from your documents, with references and page numbers. It never invents sources.'],
  send: ['إرسال', 'Send'],

  notes_title: ['الملاحظات', 'Notes'],
  projects_title: ['المشاريع', 'Projects'],
  collections_title: ['الوسوم والمجموعات', 'Tags & Collections'],
  sync_title: ['مركز المزامنة', 'Sync Center'],
  settings_title: ['الإعدادات', 'Settings'],

  save: ['حفظ', 'Save'],
  cancel: ['إلغاء', 'Cancel'],
  delete: ['حذف', 'Delete'],
  close: ['إغلاق', 'Close'],
  export: ['تصدير', 'Export'],
  import: ['استيراد', 'Import'],
  title: ['العنوان', 'Title'],
  body: ['المحتوى', 'Body'],
  tags: ['الوسوم', 'Tags'],
  type: ['النوع', 'Type'],
  size: ['الحجم', 'Size'],
  date: ['التاريخ', 'Date'],
  actions: ['إجراءات', 'Actions'],

  theme: ['المظهر', 'Theme'],
  dark: ['داكن', 'Dark'],
  light: ['فاتح', 'Light'],
  language: ['اللغة', 'Language'],
  font_size: ['حجم الخط', 'Font size'],

  backup: ['نسخة احتياطية', 'Backup'],
  restore: ['استعادة', 'Restore'],
  encrypt: ['تشفير', 'Encrypt'],
  passphrase: ['كلمة المرور', 'Passphrase'],
  verified: ['تم التحقق', 'Verified'],
  not_verified: ['لم يتم التحقق', 'Not verified'],

  provider: ['مزوّد الذكاء الخارجي (اختياري)', 'External AI provider (optional)'],
  provider_on: ['مفعّل', 'Enabled'],
  provider_off: ['متوقف', 'Disabled'],
  api_key: ['مفتاح API', 'API key'],
  base_url: ['عنوان الخدمة', 'Base URL'],
  model: ['الموديل', 'Model'],

  security: ['الأمان', 'Security'],
  lock_now: ['اقفل الآن', 'Lock now'],
  unlock: ['فتح', 'Unlock'],
  set_lock: ['تعيين قفل بكلمة مرور', 'Set a passphrase lock'],
  audit_log: ['سجل العمليات', 'Activity log'],
  clear_all: ['حذف كل البيانات', 'Delete all data'],
  plugins: ['الإضافات', 'Plugins'],

  loading: ['جارٍ التحميل…', 'Loading…'],
  saved: ['تم الحفظ', 'Saved'],
  copied: ['تم النسخ', 'Copied'],
};

export function makeT(lang: Lang) {
  return (key: string, fallback?: string): string => {
    const e = dict[key];
    if (!e) return fallback ?? key;
    return lang === 'ar' ? e[0] : e[1];
  };
}
export type T = ReturnType<typeof makeT>;
