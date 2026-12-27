// Окно «Добавить запись»: сначала цель, потом короткая форма под её тип.
import { goalState } from '../logic/pace.js';
import { overallScore } from '../logic/results.js';
import { canStartEarly, formGoals, goalName } from '../logic/today.js';
import { art, h } from './dom.js';
import { examForm, labForm } from './results.js';
import { capital, parseNumber } from './text.js';

const text = (name, label, props = {}) => h('label', {}, label, h('input', { name, type: 'text', maxlength: 300, autocomplete: 'off', ...props }));
const amount = (name, label, props = {}) => text(name, label, { inputmode: 'numeric', maxlength: 15, ...props });
const radios = (name, label, options, chosen = options[0][0]) => h('fieldset', {}, h('legend', {}, label),
  h('div', { class: 'radios' }, options.map(([value, title]) => h('label', {}, h('input', { type: 'radio', name, value, checked: value === chosen, required: true }), title))));

const HINTS = { 'стоимость': 'например, 9 000 € в год или бесплатно', 'стипендия': 'есть, нет или какая' };
const fieldInput = (goal) => (f) => (f === 'статус' && goal.statuses
  ? h('label', {}, capital(f), h('select', { name: `f:${f}` }, goal.statuses.map((s) => h('option', { value: s }, s))))
  : f === 'документы' ? h('label', {}, capital(f), h('textarea', { name: `f:${f}`, maxlength: 1000 }))
  : text(`f:${f}`, capital(f), {
    ...(f.startsWith('дата') || f === 'дедлайн' ? { type: 'date' } : f === 'ссылка' ? { inputmode: 'url' } : f.startsWith('балл') ? { inputmode: 'decimal', placeholder: 'например, 7.0' } : {}),
    ...(['компания', 'вуз'].includes(f) ? { required: true } : {}), ...(HINTS[f] ? { placeholder: HINTS[f] } : {}),
  }));
// Дата самой записи вводится отдельно, поэтому такие поля не повторяем.
const ownFields = (list = []) => list.filter((f) => !['дата', 'дата отклика'].includes(f));

// У программы важен дедлайн, а не день, когда её внесли, поэтому дату записи не спрашиваем.
const dateField = (goal, value, today) => (goal.type === 'table' ? h('input', { type: 'hidden', name: 'date', value })
  : h('label', {}, { pipeline: 'Дата отклика', score: examForm.dateLabel, labs: labForm.dateLabel }[goal.type] ?? 'Дата', h('input', { type: 'date', name: 'date', value, max: today, min: canStartEarly(goal) ? null : goal.start, required: true })));

// Для каждого типа: какие поля показать и какие записи из них получатся.
const FORMS = {
  counter: {
    fields: (goal) => (goal.itemFields ? ownFields(goal.itemFields).map(fieldInput(goal)) : [text('f:заметка', 'Заметка, если хочется')]),
    entries: () => [{ kind: 'item' }],
  },
  table: {
    fields: (goal) => [h('p', { class: 'muted' }, 'Обязателен только вуз. Остальное можно дописать позже.'), ...goal.fields.map(fieldInput(goal))],
    entries: () => [{ kind: 'item' }],
  },
  pipeline: { fields: (goal) => ownFields(goal.fields).map(fieldInput(goal)), entries: () => [{ kind: 'item' }] },
  weekly_minutes: {
    fields: () => [amount('sum', 'Сколько минут', { required: true }), text('f:activity', 'Вид, если хочется')],
    entries: (d) => [{ kind: 'minutes', value: parseNumber(d.get('sum')) }],
  },
  weekly_check: {
    fields: () => [radios('yes', 'Записаны все расходы за неделю?', [['1', 'Да'], ['0', 'Нет']])],
    entries: (d) => [{ kind: 'week', value: d.get('yes') === '1' }],
  },
  monthly: {
    fields: (goal) => [radios('kind', 'Что записываем', [['item', 'Публикация'], ...(goal.prerequisite ? [['prerequisite', goal.prerequisite]] : [])]), text('f:ссылка', 'Ссылка, если есть', { inputmode: 'url' })],
    entries: (d) => [d.get('kind') === 'item' ? { kind: 'item' } : { kind: 'prerequisite', value: true }],
  },
  monthly_money: {
    fields: (goal) => [amount('sum', goal.orIncomePercent ? 'Сколько отложила, ₸ (можно пусто, если вносишь доход)' : 'Сколько отложила, ₸', { required: !goal.orIncomePercent }),
      goal.orIncomePercent && amount('income', 'Доход за месяц, ₸, если хочешь считать процент')],
    entries: (d) => {
      const list = [['deposit', d.get('sum')], ['income', d.get('income')]].filter(([, v]) => v?.trim());
      return list.length ? list.map(([kind, v]) => ({ kind, value: parseNumber(v) })) : [{ kind: 'deposit', value: NaN }];
    },
  },
  savings: {
    fields: () => [radios('kind', 'Что сделала', [['deposit', 'Отложила'], ['withdrawal', 'Сняла']]), amount('sum', 'Сумма, ₸', { required: true })],
    entries: (d) => [{ kind: d.get('kind'), value: parseNumber(d.get('sum')) }],
  },
  score: { fields: examForm.fields, entries: (d, goal) => [{ kind: 'exam', ...examForm.read(d, goal, overallScore) }] },
  labs: { fields: labForm.fields, entries: (d, goal) => [{ kind: 'lab', ...labForm.read(d, goal) }] },
  steps: {
    fields: (goal, state) => [h('label', {}, 'Какой шаг выполнен', h('select', { name: 'step' }, goal.steps.filter((s) => !state.doneSteps.includes(s)).map((s) => h('option', { value: s }, s))))],
    entries: (d) => [{ kind: 'step', value: d.get('step') }],
  },
};

// Правка: значение зависит от вида записи, поля берём из цели и из самой записи.
function editFields(goal, entry) {
  const yesNo = () => [radios('value', 'Отметка', [['1', 'Да'], ['0', 'Нет']], entry.value ? '1' : '0')];
  const sum = (label) => () => [amount('value', label, { required: true, value: String(entry.value) })];
  const value = { mark: yesNo, week: yesNo, minutes: sum('Минуты'), deposit: sum('Сумма, ₸'), withdrawal: sum('Сумма, ₸'), income: sum('Доход, ₸') }[entry.kind]?.() ?? [];
  const names = entry.kind === 'item' ? ownFields(goal.itemFields ?? goal.fields ?? (goal.type === 'monthly' ? ['ссылка'] : ['заметка'])) : entry.kind === 'minutes' ? ['activity'] : [];
  const fields = [...new Set([...names, ...Object.keys(entry.fields ?? {})])].map((f) => (f === 'activity' ? text('f:activity', 'Вид, если хочется') : fieldInput(goal)(f)));
  for (const label of fields) { const input = label.querySelector('input, select, textarea'); input.value = entry.fields?.[input.name.slice(2)] ?? ''; }
  return [...value, ...fields];
}

export function openEditEntry(dialog, { doc, goal, entry, today, save }) {
  const own = { score: examForm, labs: labForm }[goal.type];
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const submit = (event) => {
    event.preventDefault();
    const d = new FormData(event.target);
    const patch = own ? { date: d.get('date'), ...own.read(d, goal, overallScore) } : { date: d.get('date'), fields: Object.fromEntries([...d].filter(([k, v]) => k.startsWith('f:') && v.trim()).map(([k, v]) => [k.slice(2), v.trim()])) };
    if (!own && d.has('value')) patch.value = typeof entry.value === 'boolean' ? d.get('value') === '1' : parseNumber(d.get('value'));
    const problem = save(patch);
    if (!problem) return dialog.close();
    error.textContent = problem;
    error.hidden = false;
  };
  openSheet(dialog, 'Исправить запись', h('form', { class: 'stack', onsubmit: submit }, own ? own.fields(goal, { entry, doc }) : editFields(goal, entry),
    dateField(goal, entry.date, today),
    error, h('button', { type: 'submit', class: 'primary' }, 'Сохранить')));
}

// Окно с заголовком. Используется для форм и открыток.
export function openSheet(dialog, title, body, { back, closeText = 'Закрыть' } = {}) {
  dialog.replaceChildren(h('div', { class: 'sheet stack' },
    h('div', { class: 'sheet-head' }, h('h2', { id: 'dialog-title', tabindex: -1 }, title),
      h('button', { type: 'button', class: 'link', onclick: back ?? (() => dialog.close()) }, back ? 'Назад' : closeText)), body));
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector('#dialog-title').focus();
}

export function openAddEntry(dialog, { doc, today, day, add, goal: only }) {
  const close = () => dialog.close();
  const show = (title, body, back) => openSheet(dialog, title, body, { back });

  function pick() {
    const goals = formGoals(doc, day).filter((g) => g.type !== 'steps' || !goalState(g, doc.log, today).isDone);
    show('Что записать?', h('div', { class: 'pick many' }, goals.map((g) =>
      h('button', { type: 'button', onclick: () => form(g) }, art(g), h('span', {}, capital(goalName(g)))))));
  }

  function form(goal) {
    const { fields, entries } = FORMS[goal.type];
    const doneSteps = doc.log.filter((e) => e.goalId === goal.id && e.kind === 'step').map((e) => e.value);
    const error = h('p', { class: 'error', role: 'alert', hidden: true });
    const submit = (event) => {
      event.preventDefault();
      const data = new FormData(event.target);
      const extra = Object.fromEntries([...data].filter(([k, v]) => k.startsWith('f:') && v.trim()).map(([k, v]) => [k.slice(2), v.trim()]));
      const list = entries(data, goal).map((e, i) => ({ goalId: goal.id, date: data.get('date'), ...e, fields: e.fields ?? (i === 0 ? extra : {}) }));
      const problem = add(list, 'Записано');
      if (!problem) return close();
      error.textContent = problem;
      error.hidden = false;
    };
    show(capital(goalName(goal)), h('form', { class: 'stack', onsubmit: submit },
      fields(goal, { doneSteps, doc }),
      dateField(goal, day, today),
      error,
      h('button', { type: 'submit', class: 'primary' }, 'Сохранить')), only ? undefined : pick);
  }

  if (only) form(only); else pick();
}
