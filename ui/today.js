// Экран «Сегодня».
import { addDays } from '../logic/dates.js';
import { activity, allMarked, dayEntries, goalName, habits, headline, isPreparation, soon, unmarkedDay } from '../logic/today.js';
import { art, h } from './dom.js';
import { deleteButtons, entryText } from './entries.js';
import { capital, dayMonth, days, fullDay, inDays, number, plural } from './text.js';

// Вопросы для трёх привычек: сегодня и за прошлый день.
const QUESTIONS = {
  sleep: ['Легла вчера до 00:00?', 'Легла накануне до 00:00?', 'Легла до 00:00'],
  kbju: ['Питание сегодня по плану?', 'Питание было по плану?', 'Питание по плану'],
  metime: ['Были 2 часа для себя?', 'Были 2 часа для себя?', '2 часа для себя'],
};
const question = (goal, i) => QUESTIONS[goal.id]?.[i] ?? goalName(goal);
const UNITS = { ночей: ['ночь', 'ночи', 'ночей'], дней: ['день', 'дня', 'дней'] };

function phrase(doc, today) {
  const f = headline(doc, today);
  switch (f.kind) {
    case 'before': return `До старта ${days(f.days)}`;
    case 'after': return 'Год целей завершён';
    case 'deadline': return f.days === 0 ? `${capital(goalName(f.goal))}: срок сегодня` : `${capital(goalName(f.goal))}: впереди ${days(f.days)}`;
    case 'year_end': return f.days === 0 ? 'Последний день года' : `До конца года ${days(f.days)}`;
    default: return `${f.number}-й день года из ${f.total}`;
  }
}

export function pageHead(doc, today, title = fullDay(today)) {
  return h('header', { class: 'head' },
    h('div', {}, h('h1', {}, title), h('p', {}, phrase(doc, today))),
    h('img', { class: 'waves', src: 'waves.svg', alt: '' }),
    h('div', { class: 'postmark', 'aria-hidden': 'true' }, h('span', {}, `${Number(today.slice(8))}.${today.slice(5, 7)}`, h('br'), today.slice(2, 4))));
}

function reserve({ goal, state }) {
  if (state.status === 'done') return h('p', { class: 'reserve' }, 'Цель набрана, можно гасить марку');
  if (state.skipsLeft < 0) return h('p', { class: 'reserve' }, 'Запас закончился, план можно пересобрать');
  const [count, word] = plural(state.skipsLeft, ...(UNITS[goal.unit] ?? UNITS['дней'])).split(/\u00a0(?=\D)/);
  return h('p', { class: 'reserve' }, 'Можно пропустить ещё ', h('span', { class: 'num' }, count), `\u00a0${word}`);
}

function habitCard(ctx, item, isToday) {
  const { goal, mark, date } = item;
  const answer = ctx.doc.answers[goal.id];
  const button = (value, label) => h('button', {
    type: 'button', class: 'choice', id: `${goal.id}-${value}`, 'aria-pressed': String(mark === value),
    'aria-label': `${question(goal, isToday ? 0 : 1)} ${label}`,
    onclick: () => mark !== value && ctx.add([{ goalId: goal.id, date, kind: 'mark', value }], `${question(goal, 2)}: ${label.toLowerCase()}`),
  }, label);
  return h('article', { class: 'stamp habit' },
    art(goal),
    h('div', {}, h('h3', {}, question(goal, isToday ? 0 : 1)), reserve(item)),
    h('div', { class: 'yesno' }, button(true, 'Да'), button(false, 'Нет')),
    typeof answer === 'string' && h('details', {}, h('summary', {}, 'Что считается'), h('p', {}, answer)));
}

function allDone(ctx, list, isToday) {
  return h('section', { class: 'stamp alldone' },
    h('h2', { id: 'all-done', tabindex: -1 }, isToday ? 'На сегодня всё' : 'День заполнен'),
    h('span', { class: 'ring', 'aria-hidden': 'true' }, '✓'),
    h('ul', { class: 'rows' }, list.map((item) => h('li', {}, h('span', {}, question(item.goal, 2)), h('strong', {}, item.mark ? 'да' : 'нет')))),
    h('button', { type: 'button', class: 'link', id: 'edit-marks', onclick: () => ctx.set({ editMarks: true }) }, 'Изменить отметки'));
}

function activityCard(ctx, day) {
  const a = activity(ctx.doc, day, ctx.today);
  if (!a) return null;
  const goal = a.goal.weeklyMinutes;
  const left = goal - a.minutes;
  const title = h('h2', {}, 'Активность');
  if (!a.counts) {
    const text = day < a.goal.start ? `Недели считаются с понедельника, ${dayMonth(a.goal.start)}.` : `Последняя неделя закончилась ${dayMonth(a.goal.deadline)}.`;
    return h('section', { class: 'stamp stack' }, title, h('p', { class: 'muted' }, text));
  }
  const plus = (m) => h('button', {
    type: 'button', class: 'choice', id: `plus-${m}`, 'aria-label': `Добавить ${m} минут активности`,
    onclick: () => ctx.add([{ goalId: a.goal.id, date: day, kind: 'minutes', value: m, fields: ctx.activityKind ? { activity: ctx.activityKind } : {} }], `Добавлено ${m} минут`),
  }, `+${m}`);
  return h('section', { class: 'stamp stack' }, title,
    h('p', {}, h('span', { class: 'num big' }, number(a.minutes)), ` из ${goal} минут за неделю`),
    h('div', { class: 'bar', role: 'progressbar', 'aria-label': 'Активность за неделю', 'aria-valuemin': 0, 'aria-valuemax': goal, 'aria-valuenow': Math.min(goal, a.minutes) }, barFill(a.minutes / goal)),
    h('p', { class: 'muted' }, left > 0 ? `Осталось ${plural(left, 'минута', 'минуты', 'минут')} до воскресенья` : 'Неделя засчитана'),
    h('div', { class: 'quick' }, [15, 30, 60, 90].map(plus)),
    h('label', {}, 'Вид, если хочется',
      h('input', { id: 'activity-kind', type: 'text', list: 'activity-kinds', maxlength: 60, autocomplete: 'off', placeholder: 'например, прогулка', value: ctx.activityKind, oninput: (e) => ctx.keep({ activityKind: e.target.value.trim() }) }),
      h('datalist', { id: 'activity-kinds' }, a.kinds.map((k) => h('option', { value: k })))));
}

function barFill(share) {
  const fill = h('i');
  fill.style.width = `${Math.min(100, Math.round(share * 100))}%`;
  return fill;
}

function soonCard(ctx) {
  const text = ({ kind, list }) => {
    const lines = (title) => [h('strong', {}, title), list.map((t) => h('span', { class: 'item' }, t))];
    if (kind === 'monthly') return lines('Дела месяца');
    if (kind === 'deadline') return list.length > 1 ? `Срок у ${plural(list.length, 'цели', 'целей', 'целей')}` : lines('Срок');
    if (kind === 'decide') return lines('Решить');
    return lines('Следующий шаг');
  };
  const list = soon(ctx.doc, ctx.today);
  return h('section', { class: 'stamp stack' }, h('h2', {}, 'Скоро'),
    list.length
      ? h('ul', { class: 'rows' }, list.map((i) => h('li', {}, h('span', {}, text(i)), h('span', { class: 'when' }, dayMonth(i.date), h('br'), inDays(i.days)))))
      : h('p', { class: 'muted' }, 'В ближайшие 14 дней сроков нет.'));
}

function entriesCard(ctx, day, isToday) {
  const list = dayEntries(ctx.doc, day);
  if (!list.length) return null;
  return h('section', { class: 'stamp stack' }, h('h2', {}, isToday ? 'Записи за сегодня' : 'Записи за этот день'),
    h('ul', { class: 'rows' }, list.map((item) => {
      return h('li', {},
        h('span', {}, h('span', { class: 'muted' }, capital(goalName(item.goal))), h('br'), entryText(item)),
        h('span', { class: 'acts' }, deleteButtons(ctx, item)));
    })));
}

function focusCard(ctx) {
  return h('section', { class: 'stamp stack' }, h('h2', {}, 'Фокусы недели'),
    h('p', { class: 'muted' }, 'Здесь будут до трёх целей с одним шагом к каждой. Выбираются в обзоре недели.'));
}

export function todayScreen(ctx) {
  const { doc, today } = ctx;
  const day = ctx.day ?? today;
  const isToday = day === today;
  const list = habits(doc, day, today);
  const complete = allMarked(list) && !ctx.editMarks;
  const gap = isToday && !allMarked(list) ? unmarkedDay(doc, today) : null;
  const go = (d) => ctx.set({ day: d === today ? null : d, editMarks: false, confirm: null });
  const canGoBack = day > addDays(today, -7) && !isPreparation(doc, addDays(day, -1));

  return h('main', { class: 'page' },
    pageHead(doc, today),
    h('nav', { class: 'dayline', 'aria-label': 'День для отметок' },
      h('button', { type: 'button', class: 'ghost', id: 'day-back', 'aria-label': 'Предыдущий день', disabled: !canGoBack, onclick: () => go(addDays(day, -1)) }, '←'),
      h('strong', { 'aria-live': 'polite' }, isToday ? 'Сегодня' : day === addDays(today, -1) ? `Вчера, ${dayMonth(day)}` : fullDay(day)),
      h('button', { type: 'button', class: 'ghost', id: 'day-next', 'aria-label': 'Следующий день', disabled: isToday, onclick: () => go(addDays(day, 1)) }, '→'),
      !isToday && h('button', { type: 'button', class: 'ghost', id: 'day-today', onclick: () => go(today) }, 'Сегодня')),
    complete ? allDone(ctx, list, isToday)
      : list.length ? h('section', { class: 'habits', 'aria-label': 'Привычки' }, list.map((i) => habitCard(ctx, i, isToday)))
      : h('section', { class: 'stamp' }, h('p', {}, 'В этот день отмечать нечего.')),
    gap && h('button', { type: 'button', class: 'link on-bg', id: 'fill-gap', onclick: () => go(gap) }, `Можно дополнить: ${dayMonth(gap)}`),
    h('div', { class: 'rest' },
      h('div', { class: 'stack' }, activityCard(ctx, day), entriesCard(ctx, day, isToday)),
      h('div', { class: 'stack' }, h('button', { type: 'button', class: 'primary', id: 'add-entry', onclick: () => ctx.openForm(day) }, 'Добавить запись'), focusCard(ctx), soonCard(ctx))));
}
