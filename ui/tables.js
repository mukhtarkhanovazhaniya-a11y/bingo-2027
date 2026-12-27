// Таблицы в карточке цели: заявки и программы.
import { daysBetween } from '../logic/dates.js';
import { editEntry } from '../logic/doc.js';
import { applications, programs, safeLink } from '../logic/tables.js';
import { h } from './dom.js';
import { deleteButtons } from './entries.js';
import { capital, dayMonth, inDays, plural } from './text.js';

const field = (entry, name) => entry.fields?.[name]?.trim() ?? '';
const year = (day, today) => (day.slice(0, 4) === today.slice(0, 4) ? dayMonth(day) : `${dayMonth(day)} ${day.slice(0, 4)}`);

function linkOf(entry, name) {
  const raw = field(entry, 'ссылка');
  const href = safeLink(raw);
  if (href) return h('a', { class: 'link', href, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Открыть ссылку: ${name}` }, 'Открыть');
  return raw ? h('span', { class: 'muted' }, raw) : null;
}

const actions = (ctx, goal, entry, name) => h('div', { class: 'acts-row' }, linkOf(entry, name),
  ctx.confirm !== entry.id && h('button', { type: 'button', class: 'link', id: `edit-${entry.id}`, 'aria-label': `Изменить: ${name}`, onclick: () => ctx.openEdit(entry) }, 'Изменить'),
  deleteButtons(ctx, { goal, entry }));

function applicationCard(ctx, goal, { entry, status, next, late }) {
  const name = field(entry, 'компания') || 'Без названия';
  const step = field(entry, 'следующий шаг');
  const setStatus = (e) => ctx.change((d) => editEntry(d, entry.id, { fields: { ...entry.fields, 'статус': e.target.value } }, { today: ctx.today }), `${name}: ${e.target.value}`);
  return h('li', { class: 'card-row' },
    h('div', { class: 'row-head' }, h('h3', {}, name), h('span', { class: 'muted' }, dayMonth(entry.date))),
    (step || next) && h('p', {}, step || 'Следующий шаг', next && h('span', { class: 'muted' }, late ? `, ждёт с ${dayMonth(next)}` : `, ${dayMonth(next)}, ${inDays(daysBetween(ctx.today, next))}`)),
    h('label', { class: 'inline' }, h('span', {}, 'Статус'), h('select', { id: `status-${entry.id}`, 'aria-label': `Статус: ${name}`, onchange: setStatus },
      [...new Set([...goal.statuses, status])].map((s) => h('option', { value: s, selected: s === status }, capital(s))))),
    actions(ctx, goal, entry, name));
}

export function applicationsPart(ctx, goal) {
  const a = applications(goal, ctx.doc.log, ctx.today);
  const list = (rows) => h('ul', { class: 'cards' }, rows.map((r) => applicationCard(ctx, goal, r)));
  return h('section', { class: 'stamp stack' }, h('h2', {}, 'Заявки'),
    a.counts.length > 0 ? h('p', { class: 'muted' }, a.counts.map(([s, n]) => `${s}: ${n}`).join(' · ')) : h('p', { class: 'muted' }, 'Здесь появятся компании, статусы и следующие шаги.'),
    a.open.length > 0 && list(a.open),
    a.closed.length > 0 && h('details', { open: ctx.closedOpen, ontoggle: (e) => ctx.keep({ closedOpen: e.target.open }) }, h('summary', { id: 'closed-list' }, `Отказы: ${a.closed.length}. Они тоже считаются отправленными`), list(a.closed)));
}

function programCard(ctx, goal, { entry, deadline, missing, daysLeft }) {
  const name = field(entry, 'вуз') || 'Без названия';
  const about = [field(entry, 'программа'), field(entry, 'страна')].filter(Boolean).join(', ');
  const facts = goal.fields.filter((f) => !['вуз', 'программа', 'страна', 'дедлайн', 'ссылка'].includes(f) && field(entry, f));
  return h('li', { class: 'card-row' },
    h('div', { class: 'row-head' }, h('h3', {}, name), h('span', { class: missing.length ? 'muted' : 'full-mark' }, missing.length ? `${goal.fields.length - missing.length} из ${goal.fields.length}` : '✓ заполнена')),
    about && h('p', {}, about),
    deadline && h('p', {}, h('strong', {}, `Дедлайн ${year(deadline, ctx.today)}`), h('span', { class: 'muted' }, daysLeft >= 0 ? `, ${inDays(daysLeft)}` : ', уже прошёл')),
    facts.length > 0 && h('details', {}, h('summary', {}, 'Подробности'), h('dl', {}, facts.map((f) => [h('dt', {}, capital(f)), h('dd', {}, field(entry, f))]))),
    missing.length > 0 && h('p', { class: 'muted' }, `Осталось: ${missing.join(', ')}`),
    actions(ctx, goal, entry, name));
}

export function programsPart(ctx, goal) {
  const rows = programs(goal, ctx.doc.log, ctx.today);
  const full = rows.filter((r) => !r.missing.length).length;
  return h('section', { class: 'stamp stack' }, h('h2', {}, 'Программы'),
    h('p', { class: 'muted' }, rows.length ? `${plural(rows.length, 'программа', 'программы', 'программ')} в списке, полностью заполнено ${full}` : 'Начни с вуза и дедлайна, остальное можно дописать позже. Программа засчитается, когда заполнены все поля.'),
    rows.length > 0 && h('ul', { class: 'cards' }, rows.map((r) => programCard(ctx, goal, r))));
}
