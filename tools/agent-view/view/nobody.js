// The page when there is no agent to show: the line comes down, coils up and rests, on the dark wall of an agent that is closed.
import { board, leftOf, scaleFor } from './board.js';
import { lookOf } from './paint.js';
import { dress, h, put } from './parts.js';

// lost: says whether the page has lost its server. Then nobody knows whether an agent runs.
export function nobody({ begin = 'first', lost }) {
  const look = lookOf({ status: 'closed' }), brush = board(), title = h('h2', { class: 'title' });
  const text = h('p', {}, h('span', {}, 'Start Claude Code in any folder.'), ' ', h('span', {}, 'It shows up here within a few seconds.')), words = h('div', { class: 'words' }, title, text);
  const el = dress(h('section', { class: 'stage nobody' }, ...brush.nodes, words), { '--wall': look.wall, '--ink': look.ink, '--on': look.wall });
  let W = 0, H = 0, how = begin === 'still' ? 'jump' : 'write';

  // The coil lies under the words, or beside them in a low window: where it can be bigger.
  function fitIn() {
    const w = el.clientWidth, narrow = w < 560;
    el.toggleAttribute('data-narrow', narrow); title.dataset.size = narrow ? 'big' : 'huge';
    dress(el, { '--text': `${narrow ? 80 : w >= 1000 ? 136 : 104}px` });
    const tall = el.clientHeight;
    if (w === W && tall === H) return brush.size(W, H); // the screen can have other pixels now
    W = w; H = tall; words.style.width = '';
    const under = scaleFor('coil', W, H - words.offsetHeight, false), beside = narrow ? 0 : scaleFor('coil', W, H, true), scale = Math.max(under, beside);
    if (beside > under) words.style.width = `${leftOf('coil', W, scale)}px`;
    brush.size(W, H); brush.face('wait', false, true); brush.show({ figure: 'coil', look, H, scale }, how, 120); how = 'jump';
  }
  const say = () => { put(title, `No agent ${lost() ? 'was' : 'is'} running`); text.hidden = lost(); };
  const size = new ResizeObserver(fitIn); size.observe(el);
  return { el, update() { say(); fitIn(); }, tick: say, close() { size.disconnect(); el.remove(); } };
}
