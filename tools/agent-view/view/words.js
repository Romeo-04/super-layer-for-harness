// What one agent says about itself. The Plan and the Map share both blocks: the head with its name and goal, and the
// words that tell what it does now.
import { CSS, calm, follow } from './motion.js';
import { STATUS, doing, figure, h, icon, many, modelName, put, runsOf, say, span, stepsOf } from './parts.js';

// A chat can stay open for days, so an agent that works counts from the message that set it to work.
export const since = (a, now) => a.status === 'working' ? `Working for ${span(now - runsOf(a, now).at(-1)[0])}` : `Started ${span(now - a.started)} ago`;

export function headOf(pick) {
  let agent, had = '';
  const up = h('button', { class: 'parent', type: 'button', onclick: (e) => pick(agent.parent, e) }, icon('back', 16), h('span', {}, 'The agent that sent it'));
  const name = h('h1', {}), goal = h('p', { class: 'goal' }), issue = h('p', { class: 'issue' }), about = h('ul', { class: 'about' });
  return {
    el: h('div', { class: 'in' }, up, name, goal, issue, about),
    fill(next, now) {
      agent = next; up.hidden = !agent.parent; put(name, agent.name);
      const aim = agent.plan?.goal ?? (stepsOf(agent).length ? agent.request : '') ?? ''; put(goal, aim); goal.hidden = !aim;
      issue.hidden = !agent.issue; if (agent.issue) put(issue, `Issue ${agent.issue.number}${agent.issue.title ? `: ${agent.issue.title}` : ''}`);
      const facts = [since(agent, now), agent.kind === 'sub' ? agent.type : agent.project, agent.branch, modelName(agent.model)].filter(Boolean), key = facts.join('|');
      if (had !== key) { had = key; about.replaceChildren(...facts.map((f) => h('li', {}, f))); }
    },
  };
}

// The words for this moment. busy: how many of its helpers still work. A time that counts on stands apart in "time": words
// that change come in again, and a time only counts.
export function telling(agent, busy, now) {
  const q = agent.ask?.questions?.[0], act = agent.now, waited = span(now - (agent.last ?? now)), its = { figure: figure(agent), face: doing(agent) };
  if (agent.status === 'needs' && q) return { ...its, title: q.question, now: 'Asked', time: `${span(now - (agent.ask.t ?? now))} ago`, options: q.options, says: `Answer it in the agent’s chat${agent.ask.questions.length > 1 ? `. ${many(agent.ask.questions.length - 1, 'more question')} there` : ''}.` };
  const line = agent.status === 'working' ? { icon: act?.kind ?? 'think', now: `${say(act) || 'Thinking'}${agent.hold ? '. It may need your permission' : ''}`, time: span(now - (act?.t ?? agent.last ?? now)) }
    : agent.status === 'idle' ? { icon: 'wait', now: busy ? `Waiting for ${many(busy, 'helper')}` : `Waiting for your next message${agent.waits ? `, with ${many(agent.waits, 'command')} still running` : ''}`, time: now - agent.last < 5e3 ? '' : waited }
    : { icon: agent.status === 'closed' ? 'closed' : 'tick', now: STATUS[agent.status], time: `${waited} ago` };
  return { ...its, ...line, says: agent.says?.text };
}

export function wordBlock() {
  const title = h('h2', { class: 'title', tabindex: -1 }), now = h('p', { class: 'now' }), items = h('ul', { class: 'items' }), says = h('p', { class: 'says' }), of = h('span', { class: 'of' }), el = h('div', { class: 'words' }, title, now, items, says, of);
  let what = null, sign, time, listed, said = null, sized;
  function write(t, small, still) {
    const lively = !still && !calm();
    put(title, t.title); put(of, t.of ?? '');
    if (what !== t.now || sign !== t.icon) {
      const fresh = what != null && lively;
      what = t.now; sign = t.icon;
      now.replaceChildren(...[t.icon && icon(t.icon, 20), h('span', { class: 'what' }, t.now), (time = h('span', { class: 'time' }, t.time ?? ''))].filter(Boolean));
      if (fresh) now.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: CSS.out });
    } else if (time) put(time, t.time ?? '');
    const list = t.options ?? t.items ?? [], had = list.join('|');
    if (listed !== had) { listed = had; items.replaceChildren(...list.slice(0, 5).map((x) => h('li', {}, x))); }
    items.hidden = !list.length; items.classList.toggle('options', !!t.options);
    if (said !== (t.says ?? '')) { const fresh = said != null && lively; said = t.says ?? ''; says.textContent = said; if (fresh) says.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: CSS.out }); }
    // The biggest size that keeps the title to a few lines.
    const key = `${t.title} ${el.clientWidth} ${small}`;
    if (sized !== key) { sized = key; for (const [size, lines] of small ? [['big', 3], ['mid', 5], ['low', 99]] : [['huge', 3], ['big', 4], ['mid', 5], ['low', 99]]) { title.dataset.size = size; if (Math.round(title.offsetHeight / parseFloat(getComputedStyle(title).lineHeight)) <= lines && title.scrollWidth <= title.clientWidth + 1) break; } }
  }
  return {
    el, title, of,
    forget() { what = said = null; }, // the next words come without a change of their own
    // below: what stands under these words. When the title gets longer or shorter, everything under it slides along.
    fill(t, small, still, ...below) { follow([now, items, says, of, ...below], still || what == null, () => write(t, small, still)); },
    enter(wait) {
      [title, now, items, says, of].forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: wait + i * 50, easing: CSS.out, fill: 'backwards' }));
    },
  };
}
