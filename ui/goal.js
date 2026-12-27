// Карточка цели: прогресс, личный план, гашение, пересборка и история.
import { addStep, changeGoal, releaseGoal, removeStep, restoreGoal, setPostcard, setTarget, stampGoal, unstampGoal } from '../logic/doc.js';
import { newLines, reachable, stampOf } from '../logic/board.js';
import { PERIOD_TYPES } from '../logic/progress.js';
import { formGoals, goalName } from '../logic/today.js';
import { cols, h } from './dom.js';
import { confirmButton, deleteButtons, entryText } from './entries.js';
import { errorLine, ifThenOf, needsNumber, nextStepOf, noteForm, numberField, showError } from './note-form.js';
import { monthsPart, savingsPart } from './money.js';
import { examPart, labsPart } from './results.js';
import { stampView } from './stamps.js';
import { applicationsPart, programsPart } from './tables.js';
import { capital, dayMonth, days, number, parseNumber, plural } from './text.js';

const HOLD_MS = 1000;
const HISTORY_PAGE = 10;

// Сколько нужно делать, чтобы успеть.
function needText(goal, s) {
  if (s.saving?.perMonth) return `по ${number(s.saving.perMonth)} ₸ в месяц`;
  if (s.period === 'week') return s.periodsLeft > 0 ? `${s.remaining} из ${plural(s.periodsLeft, 'оставшейся недели', 'оставшихся недель', 'оставшихся недель')}` : '';
  if (s.period === 'month') return s.periodsLeft > 0 ? `${s.remaining} из ${plural(s.periodsLeft, 'оставшегося месяца', 'оставшихся месяцев', 'оставшихся месяцев')}` : '';
  if (s.perWeek == null) return '';
  return s.perWeek >= 1 ? `${number(Math.ceil(s.perWeek))} в неделю` : `${number(Math.ceil(s.perWeek * 30.4))} в месяц`;
}

export function statusText(goal, s) {
  const need = needText(goal, s);
  const left = s.daysToDeadline;
  switch (s.status) {
    case 'warming_up': return left > 0 && s.elapsed === 0 ? 'Ещё не началась' : 'Разгоняемся';
    case 'on_track': return 'Идёшь по плану';
    case 'slipping': return `Немного отстаёт${need ? `, нужно ${need}` : ''}`;
    case 'replan':
      if (s.pastDeadline) return PERIOD_TYPES.includes(goal.type) ? 'Год закончился. То, что сделано, остаётся с тобой' : 'Срок прошёл, но марку всё ещё можно погасить';
      return 'В таком темпе не успеть. Пересоберём план?';
    case 'done': return 'Готова к гашению';
    case 'released': return `Цель отпущена ${dayMonth(goal.released.date)}`;
    case 'needs_target': return 'Назови число, и появится темп';
    default: return left > 0 ? `До срока ${days(left)}` : left === 0 ? 'Срок сегодня' : 'Срок прошёл, но марку всё ещё можно погасить';
  }
}

function progressText(goal, s) {
  if (goal.type === 'savings') return `${number(s.done)}${goal.target ? ` из ${number(goal.target)}` : ''} ₸`;
  if (goal.type === 'steps') return `${s.done} из ${plural(goal.steps.length, 'шага', 'шагов', 'шагов')}`;
  if (goal.type === 'score') return s.done ? `Лучший официальный балл ${s.done}, нужен ${goal.target}` : `Нужен балл ${goal.target}, официального пока нет`;
  if (goal.type === 'labs') return `${s.done} из ${goal.metrics.length} показателей не ниже цели`;
  return `${number(s.done)}${goal.target ? ` из ${number(goal.target)}` : ''} ${goal.unit ?? ''}`;
}

const milestoneText = (s) => (s.isDone ? '' : s.fraction >= 0.75 ? 'Три четверти позади' : s.fraction >= 0.5 ? 'Половина пути позади' : s.fraction >= 0.25 ? 'Четверть пути позади' : '');

// Кнопка, которую нужно удержать секунду. Работает пальцем, мышью, клавиатурой и с чтецом экрана.
function holdButton(act) {
  let timer = null;
  let touched = false;
  const button = h('button', { type: 'button', class: 'primary hold', id: 'stamp-it' }, h('span', {}, 'Удерживай, чтобы погасить'));
  const stop = () => { clearTimeout(timer); timer = null; button.classList.remove('holding'); };
  const start = () => { if (timer) return; touched = true; button.classList.add('holding'); timer = setTimeout(() => { stop(); act(); }, HOLD_MS); };
  const isKey = (e) => e.key === 'Enter' || e.key === ' ';
  button.addEventListener('pointerdown', (e) => { if (e.button === 0) start(); });
  for (const name of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) button.addEventListener(name, stop);
  button.addEventListener('keydown', (e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) start(); } });
  button.addEventListener('keyup', (e) => { if (isKey(e)) { e.preventDefault(); stop(); } });
  button.addEventListener('contextmenu', (e) => e.preventDefault());
  // Чтец экрана присылает только «нажатие» без удержания.
  button.addEventListener('click', (e) => { if (!touched && e.detail === 0) act(); touched = false; });
  return button;
}

function postcardForm(ctx, goal, text, done) {
  const error = errorLine();
  return h('form', { class: 'stack', onsubmit: (e) => {
    e.preventDefault();
    const value = new FormData(e.target).get('text');
    const problem = ctx.change((d) => setPostcard(d, goal.id, value), 'Открытка сохранена');
    showError(error, problem);
    if (!problem) done();
  } },
  h('label', {}, 'Что помогло? Что скажу себе из января?', h('textarea', { name: 'text', class: 'tall', maxlength: 1000, value: text })), error,
  h('button', { type: 'submit', class: 'primary' }, 'Сохранить открытку'));
}

function stampIt(ctx, goal) {
  let lines = [];
  const problem = ctx.change((d) => {
    const next = stampGoal(d, goal.id, { today: ctx.today });
    lines = newLines(d, next);
    return next;
  }, 'Марка погашена', { hit: goal.id });
  if (problem) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Если гашение уже отменили или карточку закрыли, открытку не предлагаем.
  setTimeout(() => document.getElementById('ask-unstamp') && ctx.openDialog('Открытка себе', (close) => [
    lines.map((l) => h('p', { class: 'won' }, h('strong', {}, `★ Собрана линия «${l.name}»`), l.reward && h('span', { class: 'item' }, `Твоя награда: ${l.reward}`))),
    postcardForm(ctx, goal, '', close),
  ], 'Позже'), calm ? 0 : 900);
}

function stampedPart(ctx, goal, stamp) {
  return h('section', { class: 'stamp stack' }, h('h2', {}, `Погашена ${dayMonth(stamp.date)}`),
    stamp.late && h('p', { class: 'muted' }, 'Позже срока, но дошла'),
    stamp.postcard && h('blockquote', {}, stamp.postcard),
    h('div', { class: 'acts-row' },
      h('button', { type: 'button', class: 'link', id: 'edit-postcard', onclick: () => ctx.openDialog('Открытка себе', (close) => postcardForm(ctx, goal, stamp.postcard, close)) }, stamp.postcard ? 'Изменить открытку' : 'Написать открытку'),
      confirmButton(ctx, { id: 'unstamp', label: 'Отменить гашение', yes: stamp.postcard ? 'Да, отменить и удалить открытку' : 'Да, отменить', keep: 'Оставить марку', act: () => ctx.change((d) => unstampGoal(d, goal.id), 'Гашение отменено') })));
}

function numberPart(ctx, goal) {
  const error = errorLine();
  return h('section', { class: 'stamp stack' }, h('h2', {}, 'Назови число'),
    goal.openQuestion && h('p', {}, goal.openQuestion.ask),
    h('form', { class: 'stack', onsubmit: (e) => {
      e.preventDefault();
      const value = parseNumber(new FormData(e.target).get('target'));
      showError(error, ctx.change((d) => setTarget(d, goal.id, value, ctx.today), 'Число сохранено'));
    } }, numberField(goal), error, h('button', { type: 'submit', class: 'primary' }, 'Сохранить')));
}

function stepsPart(ctx, goal, item) {
  const when = new Map(ctx.doc.log.filter((e) => e.goalId === goal.id).map((e) => [e.value, e.date]));
  const canLog = !item.stamp && formGoals(ctx.doc, ctx.today).includes(goal);
  const last = goal.steps.at(-1);
  const error = errorLine();
  return h('section', { class: 'stamp stack' }, h('h2', {}, 'Шаги'),
    h('ul', { class: 'rows' }, goal.steps.map((step, i) => h('li', {},
      h('span', {}, when.has(step) && '✓ ', step),
      when.has(step) ? h('span', { class: 'when' }, dayMonth(when.get(step)))
        : canLog && h('span', { class: 'acts' },
          step !== last && confirmButton(ctx, { id: `step${i}`, label: 'Убрать', name: `Убрать шаг: ${step}`, yes: 'Да, убрать', act: () => ctx.change((d) => removeStep(d, goal.id, step), 'Шаг убран') }),
          ctx.confirm !== `step${i}` && h('button', { type: 'button', class: 'link', id: `done${i}`, 'aria-label': `Сделано: ${step}`, onclick: () => ctx.add([{ goalId: goal.id, date: ctx.today, kind: 'step', value: step }], 'Шаг выполнен') }, h('strong', {}, 'Сделано')))))),
    canLog && h('details', {}, h('summary', { id: 'add-step' }, 'Добавить свой шаг'),
      h('form', { class: 'stack', onsubmit: (e) => {
        e.preventDefault();
        const title = new FormData(e.target).get('title');
        showError(error, ctx.change((d) => addStep(d, goal.id, title), 'Шаг добавлен'));
      } }, h('label', {}, 'Какой шаг', h('input', { name: 'title', type: 'text', maxlength: 120, autocomplete: 'off', placeholder: 'например, зуб справа сверху' })), error,
      h('button', { type: 'submit', class: 'primary' }, 'Добавить'))));
}

function replanPart(ctx, goal, item) {
  const { state } = item;
  const need = needText(goal, state);
  const max = reachable(state);
  const changeError = errorLine();
  const releaseError = errorLine();
  const urgent = state.status === 'replan';
  const canChange = goal.target != null && goal.type !== 'score';
  const body = [
    urgent && need && (max === null || max >= goal.target) && h('p', {}, h('strong', {}, 'Оставить цель. '), `Тогда нужно ${need}.`),
    canChange && h('form', { class: 'stack', onsubmit: (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      showError(changeError, ctx.change((doc) => changeGoal(doc, goal.id, { target: parseNumber(d.get('target')), reason: d.get('reason') }, ctx.today), 'Цель изменена'));
    } }, h('h3', {}, 'Изменить цель'),
    max !== null && h('p', { class: 'muted' }, `До срока ещё можно дойти до ${number(max)}`),
    h('label', {}, `Новое число вместо ${number(goal.target)}`, h('input', { name: 'target', type: 'text', inputmode: 'numeric', autocomplete: 'off', required: true, maxlength: 15 })),
    h('label', {}, 'Почему меняю', h('input', { name: 'reason', type: 'text', maxlength: 200, autocomplete: 'off', required: true })),
    changeError, h('button', { type: 'submit', class: 'choice' }, 'Изменить')),
    h('form', { class: 'stack', onsubmit: (e) => {
      e.preventDefault();
      const reason = new FormData(e.target).get('reason').trim();
      showError(releaseError, ctx.change((doc) => releaseGoal(doc, goal.id, reason, ctx.today), 'Цель отпущена'));
    } }, h('h3', {}, 'Отпустить цель'),
    h('p', { class: 'muted' }, 'Записи останутся, цель можно вернуть. Линии с ней пока не соберутся.'),
    h('label', {}, 'Почему, если хочется записать', h('input', { name: 'reason', type: 'text', maxlength: 200, autocomplete: 'off' })),
    releaseError, h('button', { type: 'submit', class: 'choice' }, 'Отпустить')),
  ];
  return urgent ? h('section', { class: 'stamp stack', id: 'replan' }, h('h2', {}, 'Пересоберём план'), body)
    : h('details', { class: 'stamp' }, h('summary', { id: 'replan-open' }, 'Изменить или отпустить цель'), h('div', { class: 'stack' }, body));
}

function historyPart(ctx, goal) {
  const all = ctx.doc.log.filter((e) => e.goalId === goal.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const shown = all.slice(0, ctx.historyCount);
  return h('section', { class: 'stamp stack' }, h('h2', {}, 'История'),
    all.length === 0 && h('p', { class: 'muted' }, 'Записей пока нет.'),
    h('ul', { class: 'rows' }, shown.map((entry) => {
      const item = { goal, entry };
      return h('li', {}, h('span', {}, h('span', { class: 'muted' }, dayMonth(entry.date), entry.date < goal.start && !goal.earlyAllowed && ', до старта, не считается'), h('br'), entryText(item)),
        h('span', { class: 'acts' },
          ctx.confirm !== entry.id && h('button', { type: 'button', class: 'link', id: `edit-${entry.id}`, 'aria-label': `Исправить: ${dayMonth(entry.date)}, ${entryText(item)}`, onclick: () => ctx.openEdit(entry) }, 'Исправить'),
          deleteButtons(ctx, item)));
    })),
    all.length > shown.length && h('button', { type: 'button', class: 'link', id: 'more', onclick: () => ctx.set({ historyCount: ctx.historyCount + HISTORY_PAGE }) }, `Показать ещё, всего ${all.length}`));
}

export function goalScreen(ctx) {
  const { doc } = ctx;
  const goal = doc.goals.find((g) => g.id === ctx.goal);
  const item = stampOf(doc, goal, ctx.today);
  const { state, stamp, look } = item;
  const note = doc.notes[goal.id];
  const lagging = !stamp && ['slipping', 'replan'].includes(state.status);
  const open = !stamp && !goal.released;
  const plan = ctx.editPlan || (!note?.why && open);
  const canAdd = open && goal.type !== 'steps' && formGoals(doc, ctx.today).includes(goal);
  return h('main', { class: 'page wide' }, cols('goal-cols', [
    h('button', { type: 'button', class: 'ghost on-bg back', id: 'back', onclick: ctx.closeGoal }, '← Все марки'),
    h('article', { class: `stamp big-stamp ${look}` },
      h('div', { class: 'big-pic' }, stampView(item, { hit: ctx.hit === goal.id })),
      h('h1', { id: 'goal-title', tabindex: -1 }, goalName(goal)),
      h('p', {}, h('strong', {}, progressText(goal, state)), milestoneText(state) && h('span', { class: 'muted' }, `. ${milestoneText(state)}`)),
      !stamp && h('p', { class: 'status' }, statusText(goal, state)),
      open && goal.type === 'daily' && state.skipsLeft >= 0 && state.status !== 'done' && h('p', {}, 'Можно пропустить ещё ', h('span', { class: 'num' }, number(state.skipsLeft))),
      open && state.period && state.skipsLeft >= 0 && state.status !== 'done' && h('p', {}, 'Запас пропусков: ', h('span', { class: 'num' }, state.skipsLeft), state.period === 'week' ? ' нед.' : ' мес.'),
      goal.original && h('p', { class: 'muted' }, `Цель изменена: было ${number(goal.original.target)}. ${goal.changes.at(-1).reason}`),
      goal.type === 'monthly' && !state.prerequisiteDone && h('p', { class: 'muted' }, `Ещё нужно: ${goal.prerequisite.toLowerCase()}`),
      goal.type === 'labs' && h('p', { class: 'muted' }, 'Нормы и лечение обсуждай с врачом'),
      h('p', { class: 'muted' }, `Когда готово: ${goal.doneRule ?? ''}`)),
  ], [
    lagging && note?.why && h('section', { class: 'stamp stack' }, h('h2', {}, 'Зачем мне это'), h('blockquote', {}, note.why)),
    look === 'ready' && h('section', { class: 'stamp stack ready-box' }, h('h2', {}, 'Можно гасить марку'), state.late && h('p', { class: 'muted' }, 'Срок уже прошёл, на марке будет пометка'), holdButton(() => stampIt(ctx, goal)), h('p', { class: 'muted' }, 'Держи кнопку одну секунду')),
    stamp && stampedPart(ctx, goal, stamp),
    goal.released && h('section', { class: 'stamp stack' }, h('h2', {}, 'Цель отпущена'), goal.released.reason && h('p', {}, goal.released.reason),
      h('button', { type: 'button', class: 'primary', id: 'restore', onclick: () => ctx.change((d) => restoreGoal(d, goal.id), 'Цель вернулась') }, 'Вернуть цель')),
    open && needsNumber(goal) && numberPart(ctx, goal),
    open && state.status === 'replan' && !state.pastDeadline && replanPart(ctx, goal, item),
    canAdd && h('button', { type: 'button', class: 'primary', id: 'add-here', onclick: () => ctx.openForm(ctx.today, goal) }, { pipeline: 'Добавить заявку', table: 'Добавить программу', score: 'Внести результат', labs: 'Внести анализы' }[goal.type] ?? 'Добавить запись'),
    open && goal.type === 'daily' && h('p', { class: 'on-bg' }, 'Новые дни отмечаются на экране «Сегодня».'),
    goal.type === 'monthly_money' && monthsPart(ctx, goal, open),
    goal.type === 'savings' && savingsPart(ctx, goal, state, open),
    goal.type === 'steps' && !goal.released && stepsPart(ctx, goal, item),
    open && h('section', { class: 'stamp stack' }, h('h2', {}, plan ? 'Мой план' : 'Следующий шаг'),
      plan ? [noteForm(ctx, goal, { state, onSaved: () => ctx.set({ editPlan: false }, 'edit-plan') }), ctx.editPlan && h('button', { type: 'button', class: 'link', id: 'cancel-plan', onclick: () => ctx.set({ editPlan: false }, 'edit-plan') }, 'Не менять')]
        : [h('p', { class: 'step' }, nextStepOf(doc, goal, state)), h('p', { class: 'muted' }, ifThenOf(doc, goal)),
          h('button', { type: 'button', class: 'link', id: 'edit-plan', onclick: () => ctx.set({ editPlan: true }) }, 'Изменить шаг, план или «Зачем мне это»')]),
    open && !(state.status === 'replan' && !state.pastDeadline) && replanPart(ctx, goal, { ...item, state: { ...state, status: '' } }),
    goal.type === 'pipeline' ? applicationsPart(ctx, goal) : goal.type === 'table' ? programsPart(ctx, goal) : goal.type === 'score' ? examPart(ctx, goal, open) : goal.type === 'labs' ? labsPart(ctx, goal) : historyPart(ctx, goal),
  ]));
}
