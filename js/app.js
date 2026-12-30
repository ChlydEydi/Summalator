import { example } from './example.js';
import { SERVICES, ask } from './model.js';
import { imagePrompt, notesPrompt, summaryPrompt } from './prompts.js';
import { ACCEPT, readFile } from './readers.js';
import { errorView, h, resultView, waitView } from './render.js';
import { getSettings, isReady, saveSettings } from './settings.js';
import { cleanImage, cleanSummary, splitText, toMarkdown } from './text.js';

const IMAGES_AT_ONCE = 4;
const $ = id => document.getElementById(id);
const files = [];
let current = null;
let waiting = [];
let queue = Promise.resolve();

/* ---------- reading ---------- */

async function summarize(item, text) {
  const { signal } = item.stop;
  const settings = getSettings();
  const parts = splitText(text);
  let source = text;
  if (parts.length > 1) {
    const notes = [];
    for (const [i, part] of parts.entries()) {
      say(item, `Reading part ${i + 1} of ${parts.length}…`);
      const answer = await ask(settings, notesPrompt({ name: item.name, text: part, part: i + 1, total: parts.length }), { signal });
      notes.push((Array.isArray(answer.notes) ? answer.notes : [answer.notes]).join('\n'));
    }
    source = notes.join('\n\n');
  }
  say(item, 'Finding the main points and putting them in English…');
  item.summary = cleanSummary(await ask(settings, summaryPrompt({ name: item.name, text: source, mode: item.mode, isNotes: parts.length > 1 }), { signal }));
}

async function readImage(item, image) {
  image.error = '';
  try {
    image.reading = cleanImage(await ask(getSettings(), imagePrompt(), { image: image.blob, signal: item.stop.signal }));
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    image.error = err.message;
  }
}

async function readImages(item, count) {
  const next = item.images.filter(i => !i.reading && !i.error).slice(0, count);
  for (const [i, image] of next.entries()) {
    const message = `Reading image ${i + 1} of ${next.length}…`;
    if (item.state === 'working') say(item, message);
    else { item.busy = message; draw(); }
    await readImage(item, image);
  }
  item.busy = '';
}

async function run(item) {
  if (item.state !== 'waiting') return;
  item.stop = new AbortController();
  item.state = 'working';
  item.error = '';
  try {
    say(item, 'Opening the file…');
    const { text, images } = await readFile(item.file);
    if (!text && !images.length) throw new Error('No text or images were found in this file.');
    item.images = images.map(i => ({ ...i, url: URL.createObjectURL(i.blob) }));
    if (text) await summarize(item, text);
    await readImages(item, IMAGES_AT_ONCE);
    item.state = 'done';
  } catch (err) {
    item.state = 'failed';
    item.error = err.name === 'AbortError' ? 'Stopped.' : err.message;
    if (item.summary) item.state = 'done';
  }
  draw();
}

function start(item) {
  item.images?.forEach(i => URL.revokeObjectURL(i.url));
  Object.assign(item, { state: 'waiting', message: 'Waiting for the file before it…', summary: null, images: [], error: '' });
  queue = queue.then(() => run(item));
  draw();
}

function add(list) {
  if (!list.length) return;
  if (!isReady(getSettings())) {
    waiting = list;
    openSettings();
    return;
  }
  const mode = document.querySelector('[name=mode]:checked').value;
  const added = list.map(file => ({ name: file.name, file, mode }));
  files.push(...added);
  current = added[0];
  added.forEach(start);
  $('result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* ---------- screen ---------- */

function say(item, message) {
  item.message = message;
  draw();
}

function stop(item) {
  if (item.state === 'waiting') {
    item.state = 'failed';
    item.error = 'Stopped.';
    draw();
  } else item.stop.abort();
}

async function copy(item, event) {
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText(toMarkdown(item));
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Copy failed';
  }
  setTimeout(() => { button.textContent = 'Copy'; }, 1500);
}

function download(item) {
  const url = URL.createObjectURL(new Blob([toMarkdown(item)], { type: 'text/markdown' }));
  h('a', { href: url, download: `${item.name.replace(/\.[^.]+$/, '')}-summary.md` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function draw() {
  $('tabs').hidden = files.length < 2;
  $('tabs').replaceChildren(...files.map(f => h('button', {
    title: f.name,
    onclick: () => { current = f; draw(); },
    ...(f === current ? { 'aria-current': 'true' } : {}),
  }, f.name)));

  const item = current || example;
  let view;
  if (item.state === 'waiting' || item.state === 'working') view = waitView(item.name, item.message, () => stop(item));
  else if (item.state === 'failed') view = errorView(item.name, item.error, () => start(item));
  else {
    const again = async work => {
      item.stop = new AbortController();
      try { await work(); } catch { /* stopped */ }
      item.busy = '';
      draw();
    };
    view = resultView(item, {
      onCopy: e => copy(item, e),
      onDownload: () => download(item),
      onAgain: () => start(item),
      onMore: () => again(() => readImages(item, IMAGES_AT_ONCE)),
      onRetry: image => again(() => readImage(item, image)),
    });
  }
  $('result').replaceChildren(view);
}

/* ---------- settings ---------- */

function showService() {
  const other = $('service').value === 'openai';
  $('base-row').hidden = !other;
  $('key-help').hidden = other;
}

function openSettings() {
  const s = getSettings();
  for (const id of ['service', 'base', 'key', 'model']) $(id).value = s[id];
  $('remember').checked = s.remember;
  $('settings-error').hidden = true;
  showService();
  $('settings').showModal();
}

$('service').onchange = () => {
  const service = SERVICES[$('service').value];
  $('base').value = service.base;
  $('model').value = service.model;
  $('key').value = '';
  showService();
};
$('open-settings').onclick = openSettings;
$('cancel-settings').onclick = () => $('settings').close();
$('settings').onclose = () => { waiting = []; };
$('settings').querySelector('form').onsubmit = event => {
  event.preventDefault();
  const s = { service: $('service').value, remember: $('remember').checked };
  for (const id of ['base', 'key', 'model']) s[id] = $(id).value.trim();
  if (!isReady(s)) {
    $('settings-error').textContent = s.model ? 'Enter your API key.' : 'Enter a model name.';
    $('settings-error').hidden = false;
    return;
  }
  saveSettings(s);
  const list = waiting;
  $('settings').close();
  add(list);
};

/* ---------- adding files ---------- */

$('file').accept = ACCEPT;
$('choose').onclick = () => $('file').click();
$('file').onchange = event => {
  add([...event.target.files]);
  event.target.value = '';
};

const hasFiles = event => event.dataTransfer?.types.includes('Files');
let inside = 0;
addEventListener('dragenter', e => { if (hasFiles(e) && ++inside) $('drop').classList.add('over'); });
addEventListener('dragleave', e => { if (hasFiles(e) && --inside <= 0) { inside = 0; $('drop').classList.remove('over'); } });
addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', e => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  inside = 0;
  $('drop').classList.remove('over');
  add([...e.dataTransfer.files]);
});
addEventListener('paste', e => {
  if (e.target.closest?.('input')) return;
  const list = [...(e.clipboardData?.files || [])];
  if (list.length) add(list);
});

draw();
