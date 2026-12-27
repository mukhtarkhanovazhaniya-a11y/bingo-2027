// Экран «Альбом»: открытки по порядку времени и линии с наградами.
import { albumItems, rewards, setRewards, takeReward } from '../logic/album.js';
import { monthOf } from '../logic/dates.js';
import { goalName } from '../logic/today.js';
import { saveMonth } from '../logic/week.js';
import { art, h } from './dom.js';
import { confirmButton } from './entries.js';
import { errorLine, showError } from './note-form.js';
import { postmark } from './stamps.js';
import { dayMonth, monthName, plural, weekRange } from './text.js';

const monthMark = (month) => h('span', { class: 'cancel', 'aria-hidden': 'true' }, h('span', {}, `${month.slice(5)}.${month.slice(2, 4)}`));

// Картинка месяца: погашенная в этом месяце марка, иначе по очереди из целей года.
function monthArt(doc, item) {
  const goal = item.summary.stamped.at(-1) ?? doc.goals[(Number(item.month.slice(5)) * 7) % doc.goals.length];
  return art(goal);
}

function monthEditor(ctx, item) {
  ctx.openDialog(monthName(item.month), (close) => {
    const error = errorLine();
    return h('form', { class: 'stack', onsubmit: (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      const problem = ctx.change((doc) => saveMonth(doc, item.month, { text: d.get('text'), best: d.get('best') }), 'Открытка сохранена');
      showError(error, problem);
      if (!problem) close();
    } },
    item.summary.lines.length > 0 && h('fieldset', {}, h('legend', {}, 'Лучшая строка месяца'), h('div', { class: 'radios lines-pick' }, item.summary.lines.map((l) => h('label', {}, h('input', { type: 'radio', name: 'best', value: l.week, checked: item.card?.best === l.week }), l.line)))),
    h('label', {}, 'Что хочу запомнить об этом месяце', h('textarea', { name: 'text', class: 'tall', maxlength: 1000, value: item.card?.text ?? '' })),
    error, h('button', { type: 'submit', class: 'primary' }, 'Сохранить открытку'));
  });
}

function monthCardView(ctx, item) {
  const { doc } = ctx;
  const s = item.summary;
  const best = s.lines.find((l) => l.week === item.card?.best) ?? null;
  const facts = [`Отмечено ${plural(s.daysMarked, 'день', 'дня', 'дней')} из ${s.daysTotal}`, s.stamped.length > 0 && `Погашено: ${s.stamped.map(goalName).join('; ')}`].filter(Boolean);
  return h('article', { class: 'postcard' },
    h('header', {}, h('div', { class: 'pc-art' }, monthArt(doc, item), monthMark(item.month)), h('h2', {}, monthName(item.month))),
    item.card?.text && h('p', { class: 'hand' }, item.card.text),
    best && h('p', { class: 'best' }, `«${best.line}»`),
    h('ul', { class: 'facts' }, facts.map((f) => h('li', {}, f))),
    s.lines.length > 0 && h('details', {}, h('summary', {}, 'Строки недель'), h('ul', { class: 'rows' }, s.lines.map((l) => h('li', {}, h('span', {}, h('span', { class: 'muted' }, weekRange(l.week)), h('span', { class: 'item' }, l.line)))))),
    h('button', { type: 'button', class: 'link', id: `month-${item.month}`, 'aria-label': `Подписать открытку: ${monthName(item.month)}`, onclick: () => monthEditor(ctx, item) }, item.card?.text ? 'Изменить' : 'Подписать'));
}

const stampCardView = (ctx, { goal, stamp }) => h('article', { class: 'postcard small' },
  h('header', {}, h('div', { class: 'pc-art' }, art(goal), postmark(stamp.date)), h('h3', {}, goalName(goal))),
  stamp.postcard && h('p', { class: 'hand' }, stamp.postcard),
  h('ul', { class: 'facts' }, h('li', {}, `Погашена ${dayMonth(stamp.date)}${stamp.late ? ', позже срока' : ''}`)),
  h('button', { type: 'button', class: 'link', id: `card-${goal.id}`, 'aria-label': `Открыть цель: ${goalName(goal)}`, onclick: () => ctx.openGoal(goal.id, `card-${goal.id}`) }, stamp.postcard ? 'Открыть цель' : 'Написать открытку'));

export function rewardsForm(ctx, only) {
  ctx.openDialog(only ? `Награда: ${only.name}` : 'Награды за линии', (close) => {
    const error = errorLine();
    return h('form', { class: 'stack', onsubmit: (e) => {
      e.preventDefault();
      const problem = ctx.change((d) => setRewards(d, Object.fromEntries(new FormData(e.target))), 'Награды сохранены');
      showError(error, problem);
      if (!problem) close();
    } }, h('p', { class: 'muted' }, 'Придумай то, чего правда хочется. Награда может быть и бесплатной.'),
    (only ? [only] : ctx.doc.lines).map((l) => h('label', {}, l.name, h('input', { type: 'text', name: l.id, maxlength: 150, autocomplete: 'off', value: l.reward ?? '' }))),
    error, h('button', { type: 'submit', class: 'primary' }, 'Сохранить'));
  });
}

function rewardRow(ctx, { line, left, state }) {
  const text = { open: `осталось ${left}`, ready: '★ собрана', taken: `✓ получена ${line.rewardedOn ? dayMonth(line.rewardedOn) : ''}` }[state];
  return h('li', { class: 'reward' },
    h('div', { class: 'row-head' }, h('strong', {}, line.name), h('span', { class: state === 'open' ? 'muted' : 'gold' }, text)),
    h('p', { class: line.reward ? '' : 'muted' }, line.reward || 'Награда пока не придумана'),
    h('div', { class: 'acts-row' },
      state === 'ready' && h('button', { type: 'button', class: 'choice small', id: `take-${line.id}`, onclick: () => ctx.change((d) => takeReward(d, line.id, ctx.today), 'Награда получена') }, 'Награда получена'),
      state === 'taken' ? confirmButton(ctx, { id: `untake-${line.id}`, label: 'Ещё не получила', yes: 'Да, снять отметку', act: () => ctx.change((d) => takeReward(d, line.id, null), 'Отметка снята') })
        : h('button', { type: 'button', class: 'link', id: `reward-${line.id}`, 'aria-label': `Награда за линию ${line.name}`, onclick: () => rewardsForm(ctx, line) }, line.reward ? 'Изменить' : 'Придумать')));
}

export function albumScreen(ctx) {
  const { doc, today } = ctx;
  const items = albumItems(doc, today);
  const list = rewards(doc);
  const ready = list.filter((r) => r.state !== 'open').length;
  const now = monthOf(today);
  return h('main', { class: 'page wide' },
    h('header', { class: 'board-head' }, h('h1', {}, 'Альбом'), h('p', {}, String(doc.year ?? ''))),
    items.length ? h('div', { class: 'cards-wall' }, items.map((i) => (i.kind === 'month' ? monthCardView(ctx, i) : stampCardView(ctx, i))))
      : h('section', { class: 'stamp stack' }, h('h2', {}, 'Здесь будет твой год'), h('p', {}, 'Каждый месяц соберётся в открытку, а погашенные марки встанут рядом по порядку. К декабрю получится альбом.')),
    items.length > 0 && !items.some((i) => i.month === now) && h('p', { class: 'on-bg' }, `${monthName(now)} соберётся сам, когда закончится.`),
    h('section', { class: 'stamp stack', id: 'rewards' }, h('h2', {}, 'Линии и награды'), h('p', { class: 'muted' }, `Собрано ${ready} из ${list.length}`),
      h('ul', { class: 'rows rewards-list' }, list.map((r) => rewardRow(ctx, r)))));
}
