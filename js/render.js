// Builds the result view. Text from files and models only ever goes in as text nodes.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style') Object.assign(el.style, value);
    else if (key in el) el[key] = value;
    else el.setAttribute(key, value);
  }
  el.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false && c !== ''));
  return el;
}

const pair = ({ original, english }, className = '', highlight = false) =>
  h('div', { className: `pair ${className}` },
    h('p', { className: 'original' }, original),
    h('p', {}, highlight ? h('mark', {}, english) : english));

function summaryView(s) {
  return [
    h('div', { className: 'pairs' },
      h('div', { className: 'pair names' }, h('span', {}, s.language || 'Original'), h('span', {}, 'English')),
      pair(s.overview, 'overview', true)),
    s.points.length > 0 && h('section', { className: 'block' },
      h('h3', {}, 'Main points'),
      h('div', { className: 'pairs' }, s.points.map(p => pair(p)))),
    (s.facts.length > 0 || s.terms.length > 0) && h('div', { className: 'lower' },
      s.facts.length > 0 && h('section', { className: 'block' },
        h('h3', {}, 'Dates, names and numbers'),
        h('dl', { className: 'facts' }, s.facts.map(f => h('div', {}, h('dt', {}, f.label), h('dd', {}, f.value))))),
      s.terms.length > 0 && h('section', { className: 'block' },
        h('h3', {}, 'Key terms'),
        h('ul', { className: 'terms', style: { margin: 0, padding: 0 } }, s.terms.map(t => h('li', {},
          h('b', {}, t.original), t.reading && h('span', { className: 'reading' }, t.reading),
          h('div', {}, t.english, t.note && ` (${t.note.replace(/\.$/, '')})`)))))),
  ];
}

function pictureView(image, onRetry) {
  const spots = [];
  const rows = [];
  const light = (i, on) => [spots[i], rows[i]].forEach(el => el?.classList.toggle('on', on));
  const watch = i => ({ onmouseenter: () => light(i, true), onmouseleave: () => light(i, false) });
  const items = image.reading?.items || [];

  items.forEach((item, i) => {
    rows[i] = h('li', watch(i),
      h('span', { className: 'num' }, i + 1),
      h('div', {}, h('b', {}, item.original), item.reading && h('span', { className: 'reading' }, item.reading)),
      h('div', {}, h('strong', {}, item.english), item.note && h('span', { className: 'original' }, item.note)));
    if (!item.rect) return;
    const { top, left, width, height } = item.rect;
    spots[i] = h('button', {
      type: 'button', className: 'spot', 'aria-label': `${i + 1}: ${item.english}`, title: item.english,
      style: { top: `${top}%`, left: `${left}%`, width: `${width}%`, height: `${height}%` },
      onclick: () => rows[i].scrollIntoView({ block: 'center', behavior: 'smooth' }),
      onfocus: () => light(i, true), onblur: () => light(i, false), ...watch(i),
    }, h('span', {}, i + 1));
  });

  return h('figure', { className: 'picture' },
    h('div', { className: 'frame' }, h('img', { src: image.url, alt: image.reading?.overview.english || image.name }), spots.filter(Boolean)),
    h('figcaption', {},
      image.error && h('p', { className: 'error' }, `${image.name}: ${image.error} `, h('button', { className: 'plain', onclick: onRetry }, 'Try again')),
      image.reading && h('div', {},
        h('p', { className: 'original' }, image.reading.overview.original),
        h('p', {}, h('mark', {}, image.reading.overview.english)),
        items.length > 0 && h('ol', { className: 'found' }, rows))));
}

export function resultView(result, { onCopy, onDownload, onMore, onRetry, onAgain }) {
  const { summary, images = [] } = result;
  const shown = images.filter(i => i.reading || i.error);
  const left = images.length - shown.length;
  const title = summary?.title.english || result.name;
  return h('article', { className: 'result' },
    h('div', { className: 'head' },
      h('div', {},
        h('h2', {}, title),
        summary?.title.original && summary.title.original !== title && h('p', { className: 'original' }, summary.title.original),
        h('p', { className: 'hint' }, result.example ? 'Example. Add your own file to replace it.' : title === result.name ? '' : result.name)),
      h('div', { className: 'buttons' },
        h('button', { onclick: onCopy }, 'Copy'),
        h('button', { onclick: onDownload }, 'Download'))),
    result.error && h('p', { className: 'error' }, `${result.error} `, h('button', { className: 'plain', onclick: onAgain }, 'Try again')),
    summary && summaryView(summary),
    shown.length > 0 && h('section', { className: summary ? 'block' : '' },
      summary && h('h3', {}, 'Text in images'),
      shown.map(image => pictureView(image, () => onRetry(image)))),
    left > 0 && h('button', { onclick: onMore, disabled: !!result.busy }, result.busy || `Read ${left} more ${left === 1 ? 'image' : 'images'}`));
}

export const waitView = (name, message, onStop) => h('div', { className: 'wait', role: 'status' },
  h('h2', {}, name), h('p', {}, message),
  h('div', { className: 'meter' }, h('i')),
  h('button', { onclick: onStop }, 'Stop'));

export const errorView = (name, message, onRetry) => h('div', { className: 'wait' },
  h('h2', {}, name), h('p', { className: 'error', role: 'alert' }, message),
  h('button', { onclick: onRetry }, 'Try again'));
