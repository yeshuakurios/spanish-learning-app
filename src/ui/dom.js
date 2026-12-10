// Tiny DOM helper. Text is always set with textContent, never innerHTML, so content
// from the course or the server cannot inject markup.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (key === 'disabled' || key === 'checked' || key === 'hidden') el[key] = Boolean(value);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function mount(node) {
  const root = document.getElementById('app');
  root.replaceChildren(node);
  window.scrollTo(0, 0);
}

export const button = (label, onclick, kind = 'primary', extra = {}) =>
  h('button', { class: `btn btn-${kind}`, type: 'button', onclick, ...extra }, label);

export const speakButton = (text, label = '🔊 Listen') =>
  h('button', { class: 'btn btn-ghost speak', type: 'button', 'aria-label': `Listen: ${text}`, onclick: () => speakFn(text) }, label);

// Set late to avoid a circular import with speech.js
let speakFn = () => {};
export function setSpeak(fn) { speakFn = fn; }

export function progressBar(done, total) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': done },
    h('div', { class: 'bar-fill', style: `width:${pct}%` }));
}

/** The answer sheet pinned to the bottom of a question: feedback text and the Continue button. Hidden until feedback shows. */
export const sheet = (...children) => h('div', { class: 'sheet' }, ...children);
