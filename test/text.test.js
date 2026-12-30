import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanImage, cleanSummary, columnIndex, decodeText, excelDate, isDateFormat, parseReply, splitText, toMarkdown, toRect } from '../js/text.js';

test('decodes UTF-8 and GB18030', () => {
  assert.equal(decodeText(new TextEncoder().encode('你好')), '你好');
  assert.equal(decodeText(Uint8Array.from([0xd6, 0xd0, 0xb9, 0xfa])), '中国');
});

test('splits long text without losing any', () => {
  const text = Array.from({ length: 200 }, (_, i) => `第${i}段内容。`).join('\n');
  const parts = splitText(text, 300);
  assert.ok(parts.every(p => p.length <= 300));
  assert.equal(parts.join('\n'), text);
});

test('splits text that has no breaks', () => {
  assert.deepEqual(splitText('a'.repeat(25), 10).map(p => p.length), [10, 10, 5]);
});

test('reads JSON with a fence or words around it', () => {
  assert.deepEqual(parseReply('{"a":1}'), { a: 1 });
  assert.deepEqual(parseReply('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseReply('Here it is: {"a":[1]} Done.'), { a: [1] });
  assert.throws(() => parseReply('{"a":'), /incomplete/);
});

test('turns boxes into percentages', () => {
  assert.deepEqual(toRect([100, 200, 300, 600]), { top: 10, left: 20, height: 20, width: 40 });
  assert.equal(toRect([1, 2, 3]), null);
  assert.equal(toRect([0, 0, 0, 0]), null);
  assert.equal(toRect(['x', 0, 5, 5]), null);
});

test('survives missing fields in an answer', () => {
  assert.deepEqual(cleanSummary({}).points, []);
  assert.equal(cleanSummary({ points: [{ english: 'Yes' }, null] }).points.length, 1);
  assert.equal(cleanImage({ items: [{ original: '出口' }, {}] }).items.length, 1);
});

test('writes Markdown', () => {
  const summary = cleanSummary({ title: { english: 'Notice' }, overview: { english: 'Short.' }, points: [{ original: '一', english: 'One' }] });
  const md = toMarkdown({ name: 'a.txt', summary, images: [{ name: 'Image 1', reading: cleanImage({ items: [{ original: '出口', reading: 'chūkǒu', english: 'Exit' }] }) }] });
  assert.match(md, /^# Notice/);
  assert.match(md, /1\. One\n {3}一/);
  assert.match(md, /出口 \(chūkǒu\): Exit/);
});

test('reads Excel dates and columns', () => {
  assert.equal(excelDate(46082), '2026-03-01');
  assert.equal(excelDate(46082.5), '2026-03-01 12:00');
  assert.equal(excelDate(0.75), '18:00');
  assert.ok(isDateFormat('14'));
  assert.ok(isDateFormat('164', 'yyyy"年"m"月"d"日"'));
  assert.ok(!isDateFormat('165', '0.00"dollars"'));
  assert.ok(!isDateFormat('166', '[Red]#,##0'));
  assert.ok(!isDateFormat('0'));
  assert.equal(columnIndex('A1'), 0);
  assert.equal(columnIndex('AB12'), 27);
});
