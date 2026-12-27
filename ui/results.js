// Карточка экзамена и анализов.
import { setExamDay } from '../logic/doc.js';
import { askedScore, attempts, labView, sameUnit, setUnits, usualUnit, weakest } from '../logic/results.js';
import { h } from './dom.js';
import { confirmButton, deleteButtons } from './entries.js';
import { errorLine, showError } from './note-form.js';
import { dayMonth, fullDay, inDays, parseNumber } from './text.js';
import { daysBetween } from '../logic/dates.js';

const band = (n) => n.toFixed(1);
const when = (day, today) => (day.slice(0, 4) === today.slice(0, 4) ? dayMonth(day) : `${dayMonth(day)} ${day.slice(0, 4)}`);
const early = (goal, entry) => entry.date < goal.start && !goal.earlyAllowed && h('p', { class: 'muted' }, 'До старта: видно, но не засчитывается');
const actions = (ctx, goal, entry, name) => h('div', { class: 'acts-row' },
  ctx.confirm !== entry.id && h('button', { type: 'button', class: 'link', id: `edit-${entry.id}`, 'aria-label': `Изменить: ${name}`, onclick: () => ctx.openEdit(entry) }, 'Изменить'),
  deleteButtons(ctx, { goal, entry }));

function examDayPart(ctx, goal) {
  const day = ctx.doc.notes[goal.id]?.examDay;
  const left = day ? daysBetween(ctx.today, day) : null;
  const error = errorLine();
  const form = h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); const value = new FormData(e.target).get('day'); showError(error, ctx.change((d) => setExamDay(d, goal.id, value), 'Дата сохранена')); } },
    h('label', {}, 'День экзамена', h('input', { type: 'date', name: 'day', value: day ?? '', required: true, min: ctx.today })), error, h('button', { type: 'submit', class: 'choice' }, 'Сохранить дату'));
  return h('section', { class: 'stamp stack' }, h('h2', {}, 'Запись на экзамен'),
    day ? h('p', {}, h('strong', {}, fullDay(day)), left >= 0 ? `, ${inDays(left)}` : '. Внеси результат, когда он придёт') : h('p', { class: 'muted' }, 'Когда запишешься, внеси дату. За 14 дней она появится на «Сегодня».'),
    day ? [h('details', {}, h('summary', { id: 'exam-change' }, 'Изменить дату'), form),
      confirmButton(ctx, { id: 'examday', label: 'Убрать дату', yes: 'Да, убрать', act: () => ctx.change((d) => setExamDay(d, goal.id, ''), 'Дата убрана') })] : form);
}

export function examPart(ctx, goal, open) {
  const list = attempts(goal, ctx.doc.log);
  const asked = askedScore(ctx.doc);
  return [open && examDayPart(ctx, goal), h('section', { class: 'stamp stack' }, h('h2', {}, 'Попытки'),
    list.length === 0 && h('p', { class: 'muted' }, 'Начни с пробного теста: он покажет, какая часть требует больше внимания.'),
    asked && h('p', { class: 'muted' }, `Программы из твоей таблицы просят до ${band(asked)}`),
    list.length > 0 && h('ul', { class: 'cards' }, list.map((entry) => {
      const low = weakest(goal, entry);
      const name = `${entry.fields.official ? 'Официальный' : 'Пробный'} ${band(entry.value)}`;
      return h('li', { class: 'card-row' },
        h('div', { class: 'row-head' }, h('h3', {}, name), h('span', { class: 'muted' }, when(entry.date, ctx.today))),
        goal.parts.some((p) => entry.fields[p] != null) && h('div', { class: 'parts' }, goal.parts.map((p) => h('div', {}, h('span', { class: 'num' }, entry.fields[p] != null ? band(entry.fields[p]) : '–'), h('span', { class: 'muted' }, p)))),
        low.length > 0 && h('p', {}, 'Больше всего запаса для роста: ', h('strong', {}, low.join(', '))),
        early(goal, entry), actions(ctx, goal, entry, `${name}, ${dayMonth(entry.date)}`));
    })))];
}

// Сравнение только с числом из цели. Слова спокойные: норма ли это, решает врач.
function compare({ metric, unit, last }, start) {
  if (!last) return 'Результата пока нет';
  if (!unit) return 'Впиши единицу цели, и появится сравнение';
  if (!last.unit) return 'В результате не указана единица, не сравниваю';
  if (!sameUnit(unit, last.unit)) return `Единицы разные: цель в «${unit}», результат в «${last.unit}». Не сравниваю`;
  const text = last.value >= metric.min ? 'Не ниже цели' : 'Пока ниже цели';
  return last.date < start ? `${text}. Для марки нужен результат этого года` : last.value >= metric.min ? `✓ ${text}` : text;
}

function unitsForm(ctx, goal, views) {
  const error = errorLine();
  return h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); const d = new FormData(e.target); showError(error, ctx.change((doc) => setUnits(doc, goal.id, Object.fromEntries(goal.metrics.map((m) => [m.id, d.get(m.id)]))), 'Единицы сохранены')); } },
    h('p', { class: 'muted' }, 'Единицы бывают разными, и одно и то же число в них значит разное. Уточни у врача, в каких заданы твои цели.'),
    views.map((v) => h('label', {}, `${v.metric.name}, от ${v.metric.min}`, h('input', { name: v.metric.id, type: 'text', list: 'units', maxlength: 30, autocomplete: 'off', placeholder: 'единица', value: v.unit ?? '' }))),
    error, h('button', { type: 'submit', class: 'choice' }, 'Сохранить единицы'));
}
export const unitOptions = () => h('datalist', { id: 'units' }, ['нг/мл', 'мкг/л', 'нмоль/л'].map((value) => h('option', { value })));

export function labsPart(ctx, goal) {
  const views = labView(goal, ctx.doc.log);
  const rows = ctx.doc.log.filter((e) => e.goalId === goal.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const ready = views.every((v) => v.unit);
  return [
    h('section', { class: 'stamp stack' }, h('h2', {}, 'Показатели'), h('p', { class: 'muted' }, 'Нормы и лечение обсуждай с врачом.'), unitOptions(),
      views.map((v) => h('div', { class: 'card-row' }, h('h3', {}, v.metric.name),
        v.last && h('p', {}, h('span', { class: 'num big' }, String(v.last.value).replace('.', ',')), ` ${v.last.unit ?? ''}`, h('span', { class: 'muted' }, `, ${when(v.last.date, ctx.today)}`)),
        h('p', { class: v.last ? '' : 'muted' }, compare(v, goal.start)),
        h('p', { class: 'muted' }, `Цель: от ${v.metric.min}${v.unit ? ` ${v.unit}` : ''}`),
        v.before.length > 0 && h('p', { class: 'muted' }, `Раньше: ${v.before.slice(0, 4).map((b) => `${String(b.value).replace('.', ',')} (${when(b.date, ctx.today)})`).join(', ')}`))),
      ready ? h('details', {}, h('summary', { id: 'units-change' }, 'Изменить единицы цели'), unitsForm(ctx, goal, views)) : [h('h3', {}, 'Единицы твоей цели'), unitsForm(ctx, goal, views)]),
    h('section', { class: 'stamp stack' }, h('h2', {}, 'Анализы'),
      rows.length === 0 ? h('p', { class: 'muted' }, 'Внеси последние результаты как точку отсчёта. Подойдут и прошлогодние.')
        : h('ul', { class: 'cards' }, rows.map((entry) => h('li', { class: 'card-row' }, h('h3', {}, when(entry.date, ctx.today)),
          h('p', {}, goal.metrics.filter((m) => entry.fields[m.id]).map((m) => `${m.name}: ${String(entry.fields[m.id].value).replace('.', ',')} ${entry.fields[m.id].unit ?? ''}`.trim()).join('; ')),
          entry.fields.questions && h('p', {}, h('span', { class: 'muted' }, 'Вопросы врачу: '), entry.fields.questions),
          early(goal, entry), actions(ctx, goal, entry, `анализы, ${dayMonth(entry.date)}`))))),
  ];
}

// Формы. entry передаётся при правке.
const num = (v) => (v == null ? '' : String(v).replace('.', ','));
export const examForm = {
  dateLabel: 'Дата теста (для официального: день, когда пришёл результат)',
  fields: (goal, { entry }) => [
    h('fieldset', {}, h('legend', {}, 'Какой это результат'), h('div', { class: 'radios' }, [['0', 'Пробный'], ['1', 'Официальный']].map(([value, title]) => h('label', {}, h('input', { type: 'radio', name: 'official', value, checked: (entry?.fields.official ? '1' : '0') === value }), title)))),
    h('div', { class: 'two' }, goal.parts.map((p) => h('label', {}, p, h('input', { name: `p:${p}`, type: 'text', inputmode: 'decimal', maxlength: 4, autocomplete: 'off', value: num(entry?.fields[p]) })))),
    h('label', {}, 'Общий балл', h('input', { name: 'total', type: 'text', inputmode: 'decimal', maxlength: 4, autocomplete: 'off', placeholder: 'посчитаю по частям', value: num(entry?.value) })),
  ],
  read(d, goal, overall) {
    const parts = goal.parts.map((p) => [p, d.get(`p:${p}`).trim()]).filter(([, v]) => v).map(([p, v]) => [p, parseNumber(v)]);
    const total = d.get('total').trim();
    return { value: total ? parseNumber(total) : parts.length === goal.parts.length ? overall(parts.map(([, v]) => v)) ?? NaN : NaN, fields: { official: d.get('official') === '1', ...Object.fromEntries(parts) } };
  },
};
export const labForm = {
  dateLabel: 'Дата анализа',
  fields: (goal, { entry, doc }) => [unitOptions(),
    labView(goal, doc.log).map((v) => h('div', { class: 'two' },
      h('label', {}, v.metric.name, h('input', { name: `v:${v.metric.id}`, type: 'text', inputmode: 'decimal', maxlength: 10, autocomplete: 'off', value: num(entry?.fields[v.metric.id]?.value) })),
      h('label', {}, 'Единица', h('input', { name: `u:${v.metric.id}`, type: 'text', list: 'units', maxlength: 30, autocomplete: 'off', value: entry?.fields[v.metric.id]?.unit ?? usualUnit(v) })))),
    h('p', { class: 'muted' }, 'Перепиши число и единицу с бланка. Можно внести один показатель.'),
    h('label', {}, 'Вопросы врачу', h('textarea', { name: 'questions', maxlength: 1000, value: entry?.fields.questions ?? '' }))],
  read(d, goal) {
    const got = goal.metrics.filter((m) => d.get(`v:${m.id}`).trim()).map((m) => [m.id, { value: parseNumber(d.get(`v:${m.id}`)), unit: d.get(`u:${m.id}`).trim() }]);
    const questions = d.get('questions').trim();
    return { value: null, fields: { ...Object.fromEntries(got), ...(questions && { questions }) } };
  },
};
