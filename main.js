// Запуск приложения: загрузка данных, переключение экранов, сохранение и отмена.
import { backupName } from './logic/backup.js';
import { milestone } from './logic/board.js';
import { addEntry, editEntry, removeEntry } from './logic/doc.js';
import { isDay, logicalDay } from './logic/dates.js';
import { isPreparation } from './logic/today.js';
import { createStorage } from './storage.js';
import { openAddEntry, openEditEntry, openSheet } from './ui/add-entry.js';
import { appInfo, install, isInstalled, keepData, saveFile, startOffline, watchInstall } from './ui/device.js';
import { h } from './ui/dom.js';
import { goalScreen } from './ui/goal.js';
import { prepareScreen } from './ui/prepare.js';
import { albumScreen } from './ui/album.js';
import { installHelp, settingsScreen } from './ui/settings.js';
import { stampsScreen } from './ui/stamps.js';
import { fullDay } from './ui/text.js';
import { todayScreen } from './ui/today.js';
import { focusScreen } from './ui/focus.js';
import { reviewScreen, saveDrafts, weekScreen } from './ui/week.js';
import { isReviewDue } from './logic/week.js';

const UNDO_MS = 5000;
const SCREENS = { today: 'Сегодня', stamps: 'Марки', week: 'Неделя', album: 'Альбом' };
const root = document.getElementById('app');
const toast = document.getElementById('toast');
const dialog = document.getElementById('dialog');

// Пробный режим: адрес с ?demo=2027-04-14. Другая дата и отдельная память.
const demoDay = new URLSearchParams(location.search).get('demo');
const demo = isDay(demoDay) ? demoDay : null;
const getToday = () => demo ?? logicalDay(new Date());

let store = null;
try { store = createStorage(localStorage, demo ? 'bingo-demo' : 'bingo'); } catch { /* память закрыта настройками браузера */ }

let today = getToday();
let state = { screen: 'today', day: null, editMarks: false, confirm: null, activityKind: '', openNote: null, goal: null, review: null, focusWeek: null, drafts: {}, returnTo: null, editPlan: false, historyCount: 10, linesOpen: false, closedOpen: false, hit: null, info: { version: null, kept: false }, update: null };
let toastTimer;
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function showToast(message, canUndo = false) {
  clearTimeout(toastTimer);
  toast.replaceChildren(h('div', {}, h('span', {}, message), canUndo && h('button', { type: 'button', id: 'undo', onclick: undo }, 'Отменить')));
  toastTimer = setTimeout(() => toast.replaceChildren(), UNDO_MS);
}

function undo() {
  let done = false;
  try { done = store.undo(); } catch { /* сообщим ниже */ }
  showToast(done ? 'Отменено' : 'Отменить уже нельзя: данные изменились');
  render();
}

const MILESTONES = { 25: 'Четверть пути позади.', 50: 'Половина пути позади.', 75: 'Три четверти позади.', 100: 'Цель достигнута, марку можно погасить.' };

// Единственный путь записи. Возвращает текст ошибки или null.
function change(fn, message, { hit = null } = {}) {
  let reached = null;
  try {
    store.update((before) => {
      const after = fn(before);
      reached = milestone(before, after, today);
      return after;
    });
  } catch (e) {
    const text = /quota/i.test(`${e.name} ${e.message}`) ? 'Не сохранилось: на устройстве нет места' : e.message;
    showToast(text);
    return text;
  }
  state = { ...state, confirm: null, hit };
  showToast(reached ? `${message}. ${MILESTONES[reached]}` : message, true);
  render();
  state.hit = null; // штемпель ударяет один раз
  return null;
}

// Сохранить без сообщения: черновики и шаг обзора.
function quiet(fn) {
  try { store.update(fn); toast.replaceChildren(); } catch { /* черновик останется на экране */ }
}
function flushDrafts() {
  const old = state;
  state = { ...state, drafts: {} };
  saveDrafts(old, quiet);
}
// Перейти к другому шагу обзора.
function flow(fn) {
  flushDrafts();
  quiet(fn);
  render('over-title');
  scrollTo(0, 0);
}

const add = (entries, message) => change((doc) => entries.reduce(
  (d, e) => addEntry(d, e, { id: newId(), now: Date.now(), today }), doc), message);

// Копия засчитывается, только если файл действительно сохранили.
async function backup() {
  try {
    if (!await saveFile(backupName(today), store.exportText())) return showToast('Копия не сохранена');
    store.update((doc) => ({ ...doc, settings: { ...doc.settings, lastBackupAt: today } }));
    showToast('Копия готова');
  } catch (e) { showToast(e.message); }
  render();
}

function restore(text) {
  try { store.importText(text); } catch (e) { return e.message; }
  showToast('Данные загружены', true);
  render();
  return null;
}

async function refreshInfo() {
  state.info = await appInfo();
  if (state.screen === 'settings' && !dialog.open) render();
}

function set(patch, focusId) {
  state = { ...state, ...patch };
  render(focusId);
}

// Карточка цели, обзор и выбор фокусов открываются поверх раздела.
// Кнопка «Назад» телефона возвращает в раздел.
const CLOSED = { goal: null, review: null, focusWeek: null, drafts: {}, returnTo: null, editPlan: false, confirm: null, historyCount: 10 };
const isOver = () => Boolean(state.goal || state.review || state.focusWeek);
function openOver(patch, returnTo, focusId = 'over-title') {
  try { history.pushState({ over: true }, ''); } catch { /* внутри чужой страницы истории может не быть */ }
  set({ ...CLOSED, ...patch, returnTo }, focusId);
  scrollTo(0, 0);
}
const openGoal = (id, from = `stamp-${id}`) => openOver({ goal: id }, from, 'goal-title');
function leaveOver() {
  if (!isOver()) return;
  flushDrafts();
  if (dialog.open) dialog.close();
  set(CLOSED, state.returnTo);
  scrollTo(0, 0);
}
function closeOver() {
  if (history.state?.over) history.back(); else leaveOver();
}
addEventListener('popstate', leaveOver);
if (history.state?.over) history.replaceState(null, ''); // после перезагрузки начинаем с экрана «Сегодня»
document.addEventListener('visibilitychange', () => { if (document.hidden && isOver()) flushDrafts(); });

function welcome(message) {
  const error = h('p', { class: 'error', role: 'alert', hidden: !message }, message ?? '');
  const load = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      store.importText(await file.text());
      showToast('Цели загружены', true);
      render();
      keepData().then(refreshInfo);
    } catch (e) {
      error.textContent = e.message;
      error.hidden = false;
      event.target.value = '';
    }
  };
  return h('main', { class: 'page' }, h('section', { class: 'stamp stack welcome' },
    h('div', { class: 'trio' }, ['sleep', 'books', 'vacation'].map((a) => h('img', { class: 'art', src: `art/${a}.svg`, alt: '' }))),
    h('h1', {}, 'Бинго-трекер 2027'),
    installHelp({ install }),
    h('p', {}, 'Загрузи файл goals.json со своими целями или резервную копию. Данные останутся только на этом устройстве.'),
    error,
    h('label', { class: 'primary file' }, 'Загрузить мои цели', h('input', { type: 'file', id: 'file', accept: '.json,application/json', onchange: load }))));
}

const problem = (text) => h('main', { class: 'page' }, h('section', { class: 'stamp stack welcome' },
  h('h1', {}, 'Не получилось открыть данные'), h('p', {}, text), h('p', { class: 'muted' }, 'Приложение ничего не удалило и не перезаписало.')));

const GEAR = 'M12 8.5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zm0-6.500 1 3 2.300.950 2.850-1.400 1.900 1.900-1.400 2.850.950 2.300 3 1v2.700l-3 1-.950 2.300 1.400 2.850-1.900 1.900-2.850-1.400-2.300.950-1 3h-2.700l-1-3-2.300-.950-2.850 1.400-1.900-1.900 1.400-2.850-.950-2.300-3-1v-2.700l3-1 .950-2.300-1.400-2.850 1.900-1.900 2.850 1.400 2.300-.950 1-3z';
function gear() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '-1 -1 25 28');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', GEAR);
  svg.append(path);
  return svg;
}

const menu = (reviewDue) => h('nav', { class: 'menu', 'aria-label': 'Разделы' }, [...Object.entries(SCREENS), ['settings', gear()]].map(([id, name]) =>
  h('button', { type: 'button', id: `menu-${id}`, 'aria-label': id === 'settings' ? 'Настройки' : id === 'week' && reviewDue ? 'Неделя, ждёт обзор' : null, 'aria-current': state.screen === id ? 'page' : null, onclick: () => { const over = isOver() && history.state?.over; leaveOver(); if (over) history.back(); set({ screen: id, day: null, editMarks: false, confirm: null }); scrollTo(0, 0); if (id === 'settings') refreshInfo(); } }, name, id === 'week' && reviewDue && h('i', { class: 'dot' }))));

// Тема и полоски сверху и снизу экрана телефона того же цвета, что и фон.
const night = matchMedia('(prefers-color-scheme: dark)');
function paintTheme(theme) {
  const dark = theme === 'dark' || (theme !== 'light' && night.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#16232a' : '#3e6270';
}
const setTheme = (theme) => { quiet((d) => ({ ...d, settings: { ...d.settings, theme } })); render(); };
const render0 = () => { if (!dialog.open) render(); };

function view() {
  if (!store) return problem('Браузер не разрешает хранить данные. Проверь, что это не приватное окно.');
  const { status, doc, message } = store.load();
  paintTheme(doc?.settings.theme);
  if (status === 'empty') return welcome();
  if (status === 'error') return problem(message);
  const ctx = {
    ...state, doc, today, add, change, set,
    keep: (patch) => { Object.assign(state, patch); }, // запомнить без перерисовки
    remove: (id) => change((d) => removeEntry(d, id), 'Запись удалена'),
    openForm: (day, goal) => openAddEntry(dialog, { doc, today, day, add, goal }),
    openEdit: (entry) => openEditEntry(dialog, {
      doc,
      goal: doc.goals.find((g) => g.id === entry.goalId), entry, today,
      save: (patch) => change((d) => editEntry(d, entry.id, patch, { today }), 'Запись исправлена'),
    }),
    openDialog: (title, body, closeText) => openSheet(dialog, title, body(() => dialog.close()), { closeText }),
    openGoal, closeGoal: closeOver, openOver, closeOver, flow, quiet, setTheme, fresh: () => store.load().doc, live: () => state, backup, restore, install, previewImport: store.previewImport,
  };
  const screen = {
    today: () => (isPreparation(doc, today) ? prepareScreen(ctx) : todayScreen(ctx)),
    settings: () => settingsScreen(ctx),
    stamps: () => stampsScreen(ctx), week: () => weekScreen(ctx), album: () => albumScreen(ctx),
  }[state.screen];
  const over = state.goal ? goalScreen : state.review ? reviewScreen : state.focusWeek ? focusScreen : null;
  return [
    status === 'recovered' && h('p', { class: 'demo', role: 'status' }, 'Последняя версия данных не прочиталась, открыта предыдущая. Проверь последнюю отметку.'),
    over ? over(ctx) : screen(), menu(isReviewDue(doc, today)),
  ];
}

function render(focusId = document.activeElement?.id) {
  document.body.dataset.toast = state.review || state.focusWeek || (state.screen === 'today' && !state.goal) ? 'top' : 'bottom';
  const banner = demo && h('p', { class: 'demo' }, `Проба: ${fullDay(demo)}. Настоящие данные не меняются`);
  const news = state.update && h('p', { class: 'demo news' }, 'Готово обновление. Данные сохранятся. ', h('button', { type: 'button', class: 'link', id: 'update', onclick: state.update }, h('strong', {}, 'Обновить')));
  root.replaceChildren(...[banner, news, view()].flat().filter(Boolean));
  // Вернуть фокус на то же место: важно для клавиатуры и чтеца экрана.
  const target = focusId && (document.getElementById(focusId) ?? document.getElementById('all-done'));
  if (target && root.contains(target)) target.focus({ preventScroll: true });
}

// Новый день, пока приложение было открыто, и записи из другого окна.
function refresh() {
  const now = getToday();
  if (now === today) return;
  today = now;
  state = { ...state, day: null, editMarks: false };
  if (isOver()) return; // не прерываем обзор и карточку на середине
  if (dialog.open) dialog.close();
  render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
setInterval(refresh, 60000);
addEventListener('storage', () => { if (!dialog.open) render(); });

night.addEventListener('change', render0);

watchInstall(() => { if (!dialog.open) render(); });
render();
if (isInstalled()) keepData();
startOffline((update) => { state.update = update; if (!dialog.open) render(); });
