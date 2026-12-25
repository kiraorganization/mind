/* KIRA MIND — plugin architecture: built-in plugins plus user plugins loaded from a local .js file */
import { Doc, Note } from './core';
import { extractKeyTerms } from './search';

export interface PluginContext {
  docs: Doc[];
  notes: Note[];
  currentDoc?: Doc | null;
  addNote: (title: string, body: string, tags?: string[]) => Promise<void>;
  toast: (msg: string) => void;
  download: (filename: string, content: string) => void;
}

export interface PluginCommand {
  id: string;
  title: string;
  titleEn?: string;
  run: (ctx: PluginContext) => Promise<string | void> | string | void;
}

export interface PluginDef {
  id: string;
  name: string;
  version: string;
  description?: string;
  builtin?: boolean;
  commands: PluginCommand[];
}

export const builtinPlugins: PluginDef[] = [
  {
    id: 'core.wordcount', name: 'عدّاد الكلمات', version: '1.0.0', builtin: true,
    description: 'يحسب حجم كل مستند ويضيف ملاحظة بالإحصاءات.',
    commands: [{
      id: 'wordcount.run', title: 'عدّ الكلمات لكل المستندات',
      async run(ctx) {
        const rows = ctx.docs
          .slice()
          .sort((a, b) => b.words - a.words)
          .map(d => `| ${d.title} | ${d.words} | ${d.pages} | ${d.chunkCount} |`)
          .join('\n');
        const body = `| المستند | الكلمات | الصفحات | المقاطع |\n|---|---|---|---|\n${rows}`;
        await ctx.addNote('إحصاءات المكتبة', body, ['إحصاءات']);
        return `تم إنشاء ملاحظة إحصاءات لـ ${ctx.docs.length} مستند.`;
      },
    }],
  },
  {
    id: 'core.export', name: 'مُصدّر Markdown', version: '1.0.0', builtin: true,
    description: 'يصدّر المستند المفتوح حالياً كملف Markdown.',
    commands: [{
      id: 'export.current', title: 'صدّر المستند الحالي كـ Markdown',
      run(ctx) {
        const d = ctx.currentDoc;
        if (!d) return 'افتح مستنداً أولاً من المكتبة ثم أعد تشغيل الأمر.';
        ctx.download(`${d.title}.md`, `# ${d.title}\n\n${d.text}`);
        return `تم تصدير «${d.title}» كملف Markdown.`;
      },
    }],
  },
  {
    id: 'core.tags', name: 'مقترح الوسوم', version: '1.0.0', builtin: true,
    description: 'يقترح وسوماً من أكثر المصطلحات تكراراً في كل مستند.',
    commands: [{
      id: 'tags.suggest', title: 'اقترح وسوماً للمستندات',
      async run(ctx) {
        const lines = ctx.docs.slice(0, 20).map(d => {
          const terms = extractKeyTerms(d.text.slice(0, 6000), 4).map(t => t.term);
          return `- **${d.title}**: ${terms.join('، ') || '—'}`;
        });
        await ctx.addNote('وسوم مقترحة', lines.join('\n'), ['وسوم']);
        return 'تم إنشاء ملاحظة بالوسوم المقترحة.';
      },
    }],
  },
];

/** Evaluate a user plugin source. The file must `return` a plugin object. */
export function loadPluginSource(source: string): PluginDef {
  const fn = new Function(source);
  const def = fn();
  if (!def || typeof def !== 'object') throw new Error('الملف لا يعيد تعريف إضافة صالح.');
  if (!def.id || !def.name) throw new Error('الإضافة تحتاج id و name.');
  if (!Array.isArray(def.commands) || !def.commands.length) throw new Error('الإضافة تحتاج قائمة commands غير فارغة.');
  for (const c of def.commands) {
    if (!c.id || !c.title || typeof c.run !== 'function') throw new Error('كل أمر يحتاج id و title و دالة run.');
  }
  return { builtin: false, version: '1.0.0', ...def };
}

export const PLUGIN_TEMPLATE = `// KIRA MIND plugin — return an object with id, name, commands
return {
  id: 'my.plugin',
  name: 'إضافتي',
  version: '1.0.0',
  commands: [{
    id: 'my.hello',
    title: 'قل مرحباً',
    async run(ctx) {
      ctx.toast('مرحباً من إضافتك: ' + ctx.docs.length + ' مستند');
    }
  }]
};
`;
