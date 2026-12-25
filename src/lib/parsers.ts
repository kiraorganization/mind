/* KIRA MIND — document parsers. Heavy libraries are loaded on demand. */
import type { DocType } from './core';

export interface ParsedDoc {
  title: string;
  type: DocType;
  text: string;
  pages: number;
  note?: string;
}

export function extOf(name: string): string {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}

export function typeOf(name: string, mime: string): DocType {
  const e = extOf(name);
  if (e === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (e === 'docx') return 'docx';
  if (e === 'doc') return 'docx';
  if (e === 'txt') return 'txt';
  if (e === 'md' || e === 'markdown') return 'md';
  if (e === 'epub') return 'epub';
  if (e === 'html' || e === 'htm') return 'html';
  if (e === 'csv') return 'csv';
  if (e === 'xlsx' || e === 'xls') return 'xlsx';
  if (e === 'pptx') return 'pptx';
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic'].includes(e) || mime.startsWith('image/')) return 'image';
  return 'other';
}

function stripXml(xml: string): string {
  return xml.replace(/<[^>]+>/g, ' ');
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)));
}

export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,noscript,svg').forEach(n => n.remove());
  const blocks: string[] = [];
  doc.body?.querySelectorAll('h1,h2,h3,h4,p,li,td,blockquote,pre').forEach(el => {
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!t) return;
    const tag = el.tagName.toLowerCase();
    if (/^h[1-4]$/.test(tag)) blocks.push('\n\n' + t + '\n');
    else blocks.push(t);
  });
  const joined = blocks.join('\n\n').trim();
  return joined || (doc.body?.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}


const FREQ_AR = ['ال', 'في', 'من', 'على', 'هذا', 'التي', 'أن', 'مع', 'إلى', 'كان'];


/** Rebuild paragraphs from PDF line breaks so sentences are never cut at a line wrap. */
export function reflowLines(text: string): string {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const paras: string[] = [];
  let cur = '';
  for (const ln of lines) {
    cur = cur ? cur + ' ' + ln : ln;
    if (/[.!?؟:]$/.test(ln) || ln.split(/\s+/).length <= 8) { paras.push(cur); cur = ''; }
  }
  if (cur) paras.push(cur);
  return paras.join('\n\n');
}

/** PDF text often comes in visual order and Arabic presentation forms; normalise both. */
export function fixArabicPdfText(input: string): string {
  const nfkc = input.normalize('NFKC');
  const score = (s: string) => FREQ_AR.reduce((a, w) => a + (s.split(w).length - 1), 0);
  const lines = nfkc.split('\n').map(line => {
    const ar = (line.match(/[\u0600-\u06FF]/g) || []).length;
    const lat = (line.match(/[A-Za-z]/g) || []).length;
    if (ar <= lat || ar === 0) return line;
    const reversed = Array.from(line).reverse().join('').replace(/[A-Za-z0-9]+/g, m => Array.from(m).reverse().join(''));
    return score(reversed) > score(line) ? reversed : line;
  });
  return lines.join('\n');
}

async function parsePdf(file: File): Promise<ParsedDoc> {
  const pdfjs: any = await import('pdfjs-dist');
  const workerUrl = (await import('./pdfWorker')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: true }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let lastY: number | null = null;
    let out = '';
    for (const item of content.items as any[]) {
      const str = item.str ?? '';
      const y = Math.round(item.transform?.[5] ?? 0);
      if (lastY !== null && Math.abs(y - lastY) > 4) out += '\n';
      out += str;
      if (item.hasEOL) out += '\n';
      lastY = y;
    }
    pages.push(out.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim());
    page.cleanup?.();
  }
  return {
    title: file.name.replace(/\.[^.]+$/, ''),
    type: 'pdf',
    text: pages.map(pg => reflowLines(fixArabicPdfText(pg))).join('\n\u000c\n'),
    pages: doc.numPages,
  };
}

async function parseDocx(file: File): Promise<ParsedDoc> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xml = await zip.file('word/document.xml')?.async('string');
  if (!xml) throw new Error('DOCX: word/document.xml غير موجود');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const paras = Array.from(doc.getElementsByTagName('w:p'));
  const out: string[] = [];
  for (const p of paras) {
    const style = p.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val') || '';
    const texts = Array.from(p.getElementsByTagName('w:t')).map(t => t.textContent || '').join('');
    const clean = texts.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    out.push(/Heading|Title/i.test(style) ? '\n\n' + clean + '\n' : clean);
  }
  const text = decodeEntities(out.join('\n\n')).trim();
  return { title: file.name.replace(/\.[^.]+$/, ''), type: 'docx', text, pages: 1 };
}

async function parsePptx(file: File): Promise<ParsedDoc> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slideNames = Object.keys(zip.files)
    .filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => parseInt(a.match(/slide(\d+)/)![1]) - parseInt(b.match(/slide(\d+)/)![1]));
  const slides: string[] = [];
  for (const n of slideNames) {
    const xml = await zip.file(n)!.async('string');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const texts = Array.from(doc.getElementsByTagName('a:t')).map(t => t.textContent || '').filter(Boolean);
    slides.push(texts.join(' ').replace(/\s+/g, ' ').trim());
  }
  return { title: file.name.replace(/\.[^.]+$/, ''), type: 'pptx', text: slides.join('\n\u000c\n'), pages: slides.length };
}

async function parseEpub(file: File): Promise<ParsedDoc> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const container = await zip.file('META-INF/container.xml')?.async('string');
  const opfPath = container?.match(/full-path="([^"]+)"/)?.[1];
  if (!opfPath) throw new Error('EPUB: container.xml غير صالح');
  const opf = await zip.file(opfPath)?.async('string');
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const manifest = new Map<string, string>();
  (opf || '').replace(/<item\b[^>]*>/g, tag => {
    const id = tag.match(/id="([^"]+)"/)?.[1];
    const href = tag.match(/href="([^"]+)"/)?.[1];
    if (id && href) manifest.set(id, decodeEntities(href));
    return tag;
  });
  const spineIds = Array.from((opf || '').matchAll(/<itemref\b[^>]*idref="([^"]+)"/g)).map(m => m[1]);
  const chapters: string[] = [];
  for (const id of spineIds) {
    const href = manifest.get(id);
    if (!href) continue;
    const path = decodeURIComponent(base + href);
    const f = zip.file(path) || zip.file(path.replace(/^\.\//, ''));
    if (!f) continue;
    const html = await f.async('string');
    const t = htmlToText(html);
    if (t) chapters.push(t);
  }
  return { title: file.name.replace(/\.[^.]+$/, ''), type: 'epub', text: chapters.join('\n\u000c\n'), pages: chapters.length };
}

async function parseXlsx(file: File): Promise<ParsedDoc> {
  const XLSX: any = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const parts: string[] = [];
  for (const name of wb.SheetNames) {
    const rows: any[][] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: false, defval: '' });
    parts.push('## ' + name);
    for (const r of rows) {
      const line = r.map(c => String(c ?? '').trim()).filter(Boolean).join(' | ');
      if (line) parts.push(line);
    }
  }
  return { title: file.name.replace(/\.[^.]+$/, ''), type: 'xlsx', text: parts.join('\n'), pages: wb.SheetNames.length };
}

function parseCsvText(text: string): string {
  return text
    .split(/\r?\n/)
    .filter(l => l.trim())
    .map(line => {
      const cells: string[] = [];
      let cur = '', q = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') {
          if (q && line[i + 1] === '"') { cur += '"'; i++; }
          else q = !q;
        } else if (c === ',' && !q) { cells.push(cur.trim()); cur = ''; }
        else cur += c;
      }
      cells.push(cur.trim());
      return cells.filter(Boolean).join(' | ');
    })
    .join('\n');
}

export async function parseFile(file: File): Promise<ParsedDoc> {
  const type = typeOf(file.name, file.type || '');
  const title = file.name.replace(/\.[^.]+$/, '');
  if (type === 'pdf') return parsePdf(file);
  if (type === 'docx') return parseDocx(file);
  if (type === 'pptx') return parsePptx(file);
  if (type === 'epub') return parseEpub(file);
  if (type === 'xlsx') return parseXlsx(file);
  if (type === 'image') {
    return {
      title, type, text: '', pages: 1,
      note: 'الصورة محفوظة كمستند في مكتبتك، لكن قراءة النص من الصور (OCR) غير مضمّنة في هذه النسخة — أضف وصفاً أو نصاً يدوياً من صفحة المستند ليصبح قابلاً للبحث.',
    };
  }
  const raw = await file.text();
  if (type === 'html') return { title, type, text: htmlToText(raw), pages: 1 };
  if (type === 'csv') return { title, type, text: parseCsvText(raw), pages: 1 };
  if (type === 'md') return { title, type, text: raw, pages: 1 };
  if (type === 'txt') return { title, type, text: raw, pages: 1 };
  return {
    title, type: 'other', text: raw.slice(0, 200000), pages: 1,
    note: 'نوع الملف غير معروف — تم استيراد النص الخام فقط.',
  };
}

export const SUPPORTED_EXT = ['pdf', 'docx', 'txt', 'md', 'epub', 'html', 'htm', 'csv', 'xlsx', 'xls', 'pptx', 'jpg', 'jpeg', 'png', 'webp'];
export const ACCEPT_ATTR = SUPPORTED_EXT.map(e => '.' + e).join(',');
