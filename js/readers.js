// Turns a file into { text, images, notes }. Everything happens in the browser.
import { columnIndex, decodeText, excelDate, isDateFormat, tidy } from './text.js';

const CDN = 'https://cdnjs.cloudflare.com/ajax/libs';
const PDFJS = '3.11.174';
const MAX_SIDE = 1600;

const loaded = {};
function script(src) {
  loaded[src] ||= new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = resolve;
    el.onerror = () => {
      delete loaded[src];
      reject(new Error('A file reader could not be loaded. Check your connection.'));
    };
    document.head.append(el);
  });
  return loaded[src];
}

async function openZip(file) {
  await script(`${CDN}/jszip/3.10.1/jszip.min.js`);
  try {
    return await window.JSZip.loadAsync(file);
  } catch {
    throw new Error('This file could not be opened. It may be damaged or locked with a password.');
  }
}

const parse = (xml, type = 'application/xml') => new DOMParser().parseFromString(xml, type);
const tags = (node, name) => [...node.getElementsByTagNameNS('*', name)];
const part = async (zip, name) => (zip.file(name) ? parse(await zip.file(name).async('string')) : null);
const partNames = (zip, pattern) => Object.keys(zip.files)
  .filter(n => pattern.test(n))
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

// Text of each paragraph, without repeating paragraphs nested in text boxes.
function paragraphs(doc) {
  return tags(doc, 'p').filter(p => !p.closest('Fallback')).map(p => {
    let line = '';
    const walk = node => {
      for (const child of node.children) {
        if (child.localName === 't') line += child.textContent;
        else if (child.localName === 'tab') line += '\t';
        else if (child.localName === 'br') line += '\n';
        else if (child.localName !== 'p' && child.localName !== 'Fallback') walk(child);
      }
    };
    walk(p);
    return line;
  }).join('\n');
}

export async function toJpeg(source) {
  const bitmap = await createImageBitmap(source);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return { size, blob: await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.88)) };
}

async function zipImages(zip, pattern) {
  const images = [];
  for (const name of partNames(zip, pattern)) {
    try {
      const { blob, size } = await toJpeg(await zip.file(name).async('blob'));
      // Icons and divider lines have nothing to read.
      if (Math.min(size.width, size.height) >= 80) images.push({ name: `Image ${images.length + 1}`, blob });
    } catch { /* not a picture the browser can show */ }
  }
  return images;
}

const PICTURE = '\\.(png|jpe?g|gif|webp|bmp)$';

async function docx(file) {
  const zip = await openZip(file);
  const text = [];
  for (const name of ['word/document.xml', 'word/footnotes.xml', 'word/endnotes.xml']) {
    const doc = await part(zip, name);
    if (doc) text.push(paragraphs(doc));
  }
  return { text: text.join('\n\n'), images: await zipImages(zip, new RegExp(`^word/media/.*${PICTURE}`, 'i')) };
}

async function pptx(file) {
  const zip = await openZip(file);
  const text = [];
  for (const name of partNames(zip, /^ppt\/slides\/slide\d+\.xml$/)) {
    const number = name.match(/(\d+)\.xml$/)[1];
    text.push(`[Slide ${number}]\n${paragraphs(await part(zip, name))}`);
    const rels = await part(zip, `ppt/slides/_rels/slide${number}.xml.rels`);
    const notes = rels && tags(rels, 'Relationship').find(r => /notesSlide$/.test(r.getAttribute('Type')));
    const doc = notes && await part(zip, notes.getAttribute('Target').replace(/^\.\.\//, 'ppt/').replace(/^\//, ''));
    if (doc) text.push(`[Notes]\n${paragraphs(doc)}`);
  }
  return { text: text.join('\n\n'), images: await zipImages(zip, new RegExp(`^ppt/media/.*${PICTURE}`, 'i')) };
}

async function xlsx(file) {
  const zip = await openZip(file);
  const strings = await part(zip, 'xl/sharedStrings.xml');
  const plain = node => tags(node, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const shared = strings ? tags(strings, 'si').map(plain) : [];
  const styles = await part(zip, 'xl/styles.xml');
  const codes = new Map(styles ? tags(styles, 'numFmt').map(f => [f.getAttribute('numFmtId'), f.getAttribute('formatCode')]) : []);
  const formats = styles ? [...(tags(styles, 'cellXfs')[0]?.children || [])].map(x => x.getAttribute('numFmtId')) : [];
  const isDate = c => {
    const id = formats[c.getAttribute('s') || 0];
    return isDateFormat(id, codes.get(id));
  };
  const cellText = c => {
    const type = c.getAttribute('t');
    if (type === 'inlineStr') return plain(c);
    const value = tags(c, 'v')[0]?.textContent ?? '';
    if (type === 's') return shared[value] ?? '';
    return value && (!type || type === 'n') && isDate(c) ? excelDate(Number(value), old) : value;
  };
  const book = await part(zip, 'xl/workbook.xml');
  const old = /^(1|true)$/.test(book && tags(book, 'workbookPr')[0]?.getAttribute('date1904'));
  const rels = await part(zip, 'xl/_rels/workbook.xml.rels');
  const text = [];
  for (const sheet of book ? tags(book, 'sheet') : []) {
    const id = [...sheet.attributes].find(a => a.localName === 'id')?.value;
    const target = rels && tags(rels, 'Relationship').find(r => r.getAttribute('Id') === id)?.getAttribute('Target');
    const doc = target && await part(zip, target.startsWith('/') ? target.slice(1) : `xl/${target}`);
    if (!doc) continue;
    const rows = tags(doc, 'row').map(row => {
      const cells = [];
      for (const c of tags(row, 'c')) {
        const value = cellText(c);
        if (value) cells[columnIndex(c.getAttribute('r')) ?? cells.length] = value;
      }
      return Array.from(cells, v => v ?? '').join('\t');
    }).filter(Boolean);
    text.push(`[Sheet: ${sheet.getAttribute('name')}]\n${rows.join('\n')}`);
  }
  return { text: text.join('\n\n'), images: await zipImages(zip, new RegExp(`^xl/media/.*${PICTURE}`, 'i')) };
}

async function pdf(file) {
  await script(`${CDN}/pdf.js/${PDFJS}/pdf.min.js`);
  const { pdfjsLib } = window;
  pdfjsLib.GlobalWorkerOptions.workerSrc = `${CDN}/pdf.js/${PDFJS}/pdf.worker.min.js`;
  let doc;
  try {
    doc = await pdfjsLib.getDocument({
      data: await file.arrayBuffer(),
      cMapUrl: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS}/cmaps/`,
      cMapPacked: true,
      isEvalSupported: false,
    }).promise;
  } catch (err) {
    throw new Error(err.name === 'PasswordException' ? 'This PDF is locked with a password.' : 'This PDF could not be opened.');
  }
  const text = [];
  const images = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const { items } = await page.getTextContent();
    const words = items.map(i => i.str + (i.hasEOL ? '\n' : '')).join('');
    if (words.replace(/\s/g, '').length > 15) {
      text.push(`[Page ${n}]\n${words}`);
    } else {
      // Scanned page: read it as a picture instead.
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: MAX_SIDE / Math.max(width, height) });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const canvasContext = canvas.getContext('2d');
      await page.render({ canvasContext, viewport }).promise;
      const { data } = canvasContext.getImageData(0, 0, canvas.width, canvas.height);
      let blank = true;
      for (let i = 0; i < data.length && blank; i += 4) blank = data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240;
      if (!blank) images.push({ name: `Page ${n}`, blob: await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.88)) });
    }
    page.cleanup();
  }
  doc.destroy();
  return { text: text.join('\n\n'), images };
}

function pageText(html, type) {
  const doc = parse(html, type);
  doc.querySelectorAll('script, style, noscript, template').forEach(el => el.remove());
  doc.querySelectorAll('p, div, li, tr, h1, h2, h3, h4, h5, h6, br, section, title').forEach(el => el.after('\n'));
  doc.querySelectorAll('td, th').forEach(el => el.after('\t'));
  return doc.documentElement.textContent.replace(/[ \t]*\n[ \t]*/g, '\n');
}

async function html(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const charset = new TextDecoder('latin1').decode(bytes.slice(0, 2048)).match(/charset=["']?([\w-]+)/i)?.[1];
  let source;
  try {
    source = new TextDecoder(charset || 'utf-8', { fatal: true }).decode(bytes);
  } catch {
    source = decodeText(bytes);
  }
  return { text: pageText(source, 'text/html') };
}

async function epub(file) {
  const zip = await openZip(file);
  const text = [];
  for (const name of partNames(zip, /\.x?html?$/i)) text.push(pageText(await zip.file(name).async('string'), 'text/html'));
  return { text: text.join('\n\n') };
}

const plain = async file => ({ text: decodeText(new Uint8Array(await file.arrayBuffer())) });

async function image(file) {
  try {
    const { blob } = await toJpeg(file);
    return { images: [{ name: file.name, blob }] };
  } catch {
    throw new Error('This image could not be opened. Save it as JPG or PNG and try again.');
  }
}

const READERS = {
  docx, pptx, xlsx, pdf, html, htm: html, epub,
  txt: plain, md: plain, csv: plain, tsv: plain, json: plain, srt: plain, vtt: plain,
  png: image, jpg: image, jpeg: image, webp: image, gif: image, bmp: image,
};

export const ACCEPT = Object.keys(READERS).map(e => `.${e}`).join(',');

export async function readFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (/^(doc|xls|ppt)$/.test(ext)) throw new Error(`Old Office file. Save it as .${ext}x and add it again.`);
  const reader = READERS[ext] || (file.type.startsWith('image/') && image);
  if (!reader) throw new Error(`.${ext} files are not supported.`);
  const { text = '', images = [] } = await reader(file);
  return { text: tidy(text), images };
}
