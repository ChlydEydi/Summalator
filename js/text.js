// Helpers with no DOM access, so they can be tested in Node.

// Old Chinese text files are often GB18030 or Big5 instead of UTF-8.
export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    const common = /[的一是不了在人有我他这這中大来來上国國为為们們和年日月]/g;
    const [best] = ['gb18030', 'big5']
      .map(enc => new TextDecoder(enc).decode(bytes))
      .map(text => [text, (text.match(common) || []).length - 5 * (text.match(/\ufffd/g) || []).length])
      .sort((a, b) => b[1] - a[1])[0];
    return best;
  }
}

// Excel stores dates as day counts; only the cell format says it is a date.
export function isDateFormat(id, code) {
  const n = Number(id);
  if (code) return /[ymdhs]/i.test(code.replace(/"[^"]*"|\[(?!h|m|s)[^\]]*\]|\\./gi, ''));
  return (n >= 14 && n <= 22) || (n >= 27 && n <= 36) || (n >= 45 && n <= 47) || (n >= 50 && n <= 58);
}

export function excelDate(serial, from1904 = false) {
  if (!Number.isFinite(serial)) return '';
  const iso = new Date(Math.round((serial + (from1904 ? 1462 : 0) - 25569) * 86400) * 1000).toISOString();
  const time = iso.slice(11, 16);
  if (serial < 1) return time;
  return time === '00:00' ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${time}`;
}

export function columnIndex(ref) {
  const letters = ref?.match(/^[A-Z]+/)?.[0];
  return letters ? [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : undefined;
}

export function tidy(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\u3000]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Split on paragraph ends where possible.
export function splitText(text, max = 40000) {
  const parts = [];
  let rest = text;
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n', max);
    if (cut < max / 2) cut = rest.lastIndexOf('。', max) + 1;
    if (cut < max / 2) cut = max;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut);
  }
  if (rest.trim()) parts.push(rest.trim());
  return parts;
}

// Models sometimes wrap JSON in a code fence or add a sentence around it.
export function parseReply(reply) {
  const text = String(reply).trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const start = text.search(/[{[]/);
  const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  for (const candidate of [text, fence && fence[1], start >= 0 && text.slice(start, end + 1)]) {
    if (!candidate) continue;
    try {
      return JSON.parse(candidate);
    } catch { /* try the next one */ }
  }
  throw new Error('The answer came back incomplete. Try again.');
}

const str = v => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
const list = v => (Array.isArray(v) ? v : []);
const pair = v => ({ original: str(v?.original), english: str(v?.english) });

export function cleanSummary(data) {
  return {
    language: str(data?.language),
    title: pair(data?.title),
    overview: pair(data?.overview),
    points: list(data?.points).map(pair).filter(p => p.english || p.original),
    facts: list(data?.facts).map(f => ({ label: str(f?.label), value: str(f?.value) })).filter(f => f.value),
    terms: list(data?.terms)
      .map(t => ({ original: str(t?.original), reading: str(t?.reading), english: str(t?.english), note: str(t?.note) }))
      .filter(t => t.original),
  };
}

// box is [top, left, bottom, right] on a 0-1000 scale; returned as percentages.
export function toRect(box) {
  if (!Array.isArray(box) || box.length !== 4 || box.some(n => !Number.isFinite(Number(n)))) return null;
  const [t, l, b, r] = box.map(n => Math.min(1000, Math.max(0, Number(n))) / 10);
  const rect = { top: Math.min(t, b), left: Math.min(l, r), height: Math.abs(b - t), width: Math.abs(r - l) };
  return rect.height > 0.2 && rect.width > 0.2 ? rect : null;
}

export function cleanImage(data) {
  return {
    overview: pair(data?.overview),
    items: list(data?.items)
      .map(i => ({ original: str(i?.original), reading: str(i?.reading), english: str(i?.english), note: str(i?.note), rect: toRect(i?.box) }))
      .filter(i => i.original),
  };
}

export function toMarkdown(result) {
  const out = [];
  const { name, summary, images = [] } = result;
  out.push(`# ${summary?.title.english || name}`, '', `Source: ${name}`, '');
  if (summary) {
    if (summary.title.original) out.push(`**${summary.title.original}**`, '');
    out.push('## Overview', '', summary.overview.original, '', summary.overview.english, '');
    if (summary.points.length) {
      out.push('## Main points', '');
      summary.points.forEach((p, i) => out.push(`${i + 1}. ${p.english}`, `   ${p.original}`));
      out.push('');
    }
    if (summary.facts.length) out.push('## Dates, names and numbers', '', ...summary.facts.map(f => `- ${f.label}: ${f.value}`), '');
    if (summary.terms.length) {
      out.push('## Key terms', '', ...summary.terms.map(t => `- ${t.original}${t.reading ? ` (${t.reading})` : ''}: ${t.english}${t.note ? `. ${t.note}` : ''}`), '');
    }
  }
  for (const img of images.filter(i => i.reading)) {
    out.push(`## ${img.name}`, '', img.reading.overview.english, '');
    img.reading.items.forEach((t, i) =>
      out.push(`${i + 1}. ${t.original}${t.reading ? ` (${t.reading})` : ''}: ${t.english}${t.note ? `. ${t.note}` : ''}`));
    out.push('');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
