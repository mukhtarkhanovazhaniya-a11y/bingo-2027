// Изменения документа. Каждая функция возвращает новую версию и не трогает старую,
// поэтому любое действие можно отменить.
import { isDay, monthOf, weekStart } from './dates.js';
import { savedNow } from './money.js';
import { entryError } from './validate.js';
import { goalState } from './pace.js';
import { SCHEMA_VERSION } from './migrate.js';

const fail = (message) => { throw new Error(message); };
const findGoal = (doc, id) => doc.goals.find((g) => g.id === id) ?? fail('Такой цели нет');
const withGoal = (doc, goal) => ({ ...doc, goals: doc.goals.map((g) => (g.id === goal.id ? goal : g)) });
const isStamped = (doc, id) => doc.stamped.some((s) => s.goalId === id);

// Новый документ из файла целей.
export function createDoc(file) {
  const answers = {};
  for (const g of file.goals) if (g.openQuestion?.answer !== undefined) answers[g.id] = g.openQuestion.answer;
  return {
    schemaVersion: SCHEMA_VERSION, year: file.year, owner: file.owner ?? '', spheres: file.spheres ?? [],
    goals: file.goals, lines: file.lines, answers,
    log: [], focus: [], reviews: [], stamped: [], notes: {}, months: [],
    settings: { theme: 'auto', lastBackupAt: null },
  };
}

// Записи, которые бывают одни на период: отметка дня, неделя расходов, доход месяца,
// выполненный шаг, оформленный профиль. Ключ показывает, какую запись новая заменит.
function slotOf(e) {
  const period = { mark: e.date, week: weekStart(e.date), income: monthOf(e.date), step: e.value, prerequisite: '' }[e.kind];
  return period === undefined ? null : `${e.goalId}|${e.kind}|${period}`;
}

function checked(doc, e, today) {
  const error = entryError(doc.goals.find((g) => g.id === e.goalId), e);
  if (error) fail(error);
  if (e.date > today) fail('Дата ещё в будущем');
  return e.kind === 'week' ? { ...e, date: weekStart(e.date) } : e;
}

// Снять можно не больше, чем накоплено.
function withEnough(doc, goalId) {
  if (doc.goals.find((g) => g.id === goalId).type === 'savings' && savedNow({ id: goalId }, doc.log) < 0) fail('Снять можно не больше, чем накоплено');
  return doc;
}

export function addEntry(doc, { goalId, date, kind, value = null, fields = {} }, { id, now, today }) {
  const e = checked(doc, { id, goalId, date, kind, value, fields, createdAt: now }, today);
  const slot = slotOf(e);
  return withEnough({ ...doc, log: [...doc.log.filter((x) => slot === null || slotOf(x) !== slot), e] }, goalId);
}

export function editEntry(doc, id, patch, { today }) {
  const old = doc.log.find((e) => e.id === id) ?? fail('Запись не найдена');
  const { date = old.date, value = old.value, fields = old.fields } = patch;
  const e = checked(doc, { ...old, date, value, fields }, today);
  const slot = slotOf(e);
  if (slot !== null && doc.log.some((x) => x.id !== id && slotOf(x) === slot)) fail('На эту дату уже есть запись');
  return withEnough({ ...doc, log: doc.log.map((x) => (x.id === id ? e : x)) }, old.goalId);
}

// Подтверждение спрашивает экран до вызова.
export function removeEntry(doc, id) {
  if (!doc.log.some((e) => e.id === id)) fail('Запись не найдена');
  return { ...doc, log: doc.log.filter((e) => e.id !== id) };
}

const checkTarget = (goal, n) => {
  const whole = !['savings', 'score'].includes(goal.type);
  if (!Number.isFinite(n) || n <= 0 || (whole && !Number.isInteger(n))) fail('Проверь число');
};

// Первый раз назвать число (решение 2).
export function setTarget(doc, goalId, target, today) {
  const goal = findGoal(doc, goalId);
  if (goal.target != null) fail('Число уже названо, его можно изменить через пересборку плана');
  if (!['counter', 'savings'].includes(goal.type)) fail('Этой цели число не нужно');
  checkTarget(goal, target);
  return withGoal(doc, { ...goal, target, targetSetOn: today });
}

// Пересборка плана: первоначальное число и причины сохраняются (решение 6).
export function changeGoal(doc, goalId, { target, reason }, today) {
  const goal = findGoal(doc, goalId);
  if (goal.target == null) fail('У этой цели нет числа');
  if (isStamped(doc, goalId)) fail('Марка уже погашена');
  if (typeof reason !== 'string' || !reason.trim()) fail('Напиши, почему меняешь цель');
  checkTarget(goal, target);
  return withGoal(doc, {
    ...goal, target,
    original: goal.original ?? { target: goal.target },
    changes: [...(goal.changes ?? []), { date: today, from: goal.target, to: target, reason }],
  });
}

// «Зачем мне это», следующий шаг и план «если… то…». Меняются только переданные поля.
export function setNote(doc, goalId, patch) {
  findGoal(doc, goalId);
  const note = { why: '', nextStep: '', ifThen: '', ...doc.notes[goalId] };
  for (const key of ['why', 'nextStep', 'ifThen']) if (typeof patch[key] === 'string') note[key] = patch[key].trim();
  return { ...doc, notes: { ...doc.notes, [goalId]: note } };
}

// Свой шаг, например ещё один зуб. Встаёт перед последним: последний шаг завершает цель.
export function addStep(doc, goalId, title) {
  const goal = findGoal(doc, goalId);
  const step = String(title ?? '').trim();
  if (goal.type !== 'steps') fail('У этой цели нет шагов');
  if (!step) fail('Напиши, что за шаг');
  if (goal.steps.includes(step)) fail('Такой шаг уже есть');
  return withGoal(doc, { ...goal, steps: [...goal.steps.slice(0, -1), step, goal.steps.at(-1)] });
}

export function removeStep(doc, goalId, step) {
  const goal = findGoal(doc, goalId);
  if (step === goal.steps?.at(-1)) fail('Последний шаг завершает цель, его нельзя убрать');
  if (!goal.steps?.includes(step)) fail('Такого шага нет');
  if (doc.log.some((e) => e.goalId === goalId && e.value === step)) fail('Этот шаг уже отмечен. Сначала удали отметку');
  return withGoal(doc, { ...goal, steps: goal.steps.filter((s) => s !== step) });
}

// К какому дню нужны накопленные деньги. Пустая строка возвращает общий срок.
export function setNeedBy(doc, goalId, day) {
  const { needBy, ...goal } = findGoal(doc, goalId);
  if (goal.type !== 'savings') fail('Дата нужна только накоплениям');
  if (!day) return withGoal(doc, goal);
  if (!isDay(day) || day < goal.start) fail('Проверь дату');
  if (day > goal.deadline) fail('Дата не может быть позже общего срока цели');
  return withGoal(doc, { ...goal, needBy: day });
}

// День, на который записалась на экзамен. Пустая строка убирает дату.
export function setExamDay(doc, goalId, day) {
  findGoal(doc, goalId);
  if (day && !isDay(day)) fail('Проверь дату');
  return { ...doc, notes: { ...doc.notes, [goalId]: { why: '', nextStep: '', ifThen: '', ...doc.notes[goalId], examDay: day || null } } };
}

// Ответ на вопрос из файла целей. После ответа напоминание «решить» больше не нужно.
export function setAnswer(doc, goalId, answer) {
  const goal = findGoal(doc, goalId);
  if (!goal.openQuestion) fail('У этой цели нет вопроса');
  const { decideBy, ...openQuestion } = goal.openQuestion;
  return { ...withGoal(doc, { ...goal, openQuestion }), answers: { ...doc.answers, [goalId]: answer } };
}

export function releaseGoal(doc, goalId, reason, today) {
  if (isStamped(doc, goalId)) fail('Марка уже погашена');
  return withGoal(doc, { ...findGoal(doc, goalId), released: { date: today, reason } });
}

export function restoreGoal(doc, goalId) {
  const { released, ...goal } = findGoal(doc, goalId);
  return withGoal(doc, goal);
}

export function stampGoal(doc, goalId, { today, postcard = '' }) {
  if (isStamped(doc, goalId)) fail('Марка уже погашена');
  const state = goalState(findGoal(doc, goalId), doc.log, today);
  if (state.status !== 'done') fail('Цель ещё в пути');
  return { ...doc, stamped: [...doc.stamped, { goalId, date: today, postcard, late: state.late }] };
}

export function setPostcard(doc, goalId, text) {
  if (!isStamped(doc, goalId)) fail('Марка ещё не погашена');
  return { ...doc, stamped: doc.stamped.map((s) => (s.goalId === goalId ? { ...s, postcard: text.trim() } : s)) };
}

export const unstampGoal = (doc, goalId) => ({ ...doc, stamped: doc.stamped.filter((s) => s.goalId !== goalId) });
