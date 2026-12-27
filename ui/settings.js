// Настройки: копии, вид, награды, ответы, напоминания, отчёт и сведения о приложении.
import { backupDue, daysWithoutBackup } from '../logic/backup.js';
import { canInstall, isApple, isInstalled } from './device.js';
import { cols, h } from './dom.js';
import { rewardsForm } from './album.js';
import { answersDialog, calendarDialog, reportDialog } from './extras.js';
import { errorLine, showError } from './note-form.js';
import { dayMonth, days, number, plural } from './text.js';

const records = (n) => plural(n, 'запись', 'записи', 'записей');
const marks = (n) => plural(n, 'марка', 'марки', 'марок');

export function installHelp(ctx) {
  if (isInstalled()) return null;
  if (canInstall()) return h('button', { type: 'button', class: 'choice', id: 'install', onclick: ctx.install }, 'Установить на главный экран');
  if (isApple()) return h('div', {}, h('p', {}, h('strong', {}, 'Сначала добавь трекер на экран «Домой».')),
    h('ol', {}, h('li', {}, 'Открой эту страницу в Safari.'), h('li', {}, 'Нажми «Поделиться», это квадрат со стрелкой вверх.'), h('li', {}, 'Выбери «На экран „Домой“» и нажми «Добавить».'), h('li', {}, 'Открой трекер с новой иконки и загрузи цели там.')),
    h('p', { class: 'muted' }, 'У иконки своя память: то, что загружено в Safari, в ней не появится.'));
  return h('p', { class: 'muted' }, 'Чтобы открывать трекер с главного экрана, выбери в меню браузера «Установить» или «Добавить на главный экран».');
}

export function backupNotice(ctx) {
  if (!backupDue(ctx.doc, ctx.today)) return null;
  return h('section', { class: 'stamp stack' }, h('h2', {}, 'Пора сохранить копию'),
    h('p', {}, `${ctx.doc.settings.lastBackupAt ? `Последняя копия: ${dayMonth(ctx.doc.settings.lastBackupAt)}` : 'Копии ещё не было'}. Это займёт полминуты.`),
    h('button', { type: 'button', class: 'primary', id: 'backup-now', onclick: ctx.backup }, 'Сохранить копию'));
}

// Что изменится после загрузки файла.
function previewBody(ctx, preview, text, close) {
  const error = errorLine();
  const side = (title, s) => h('li', {}, h('span', {}, title), h('span', { class: 'when' }, records(s.entries), s.last && h('span', { class: 'item' }, `последняя ${dayMonth(s.last)}`), h('span', { class: 'item' }, `погашено: ${marks(s.stamped)}`)));
  const parts = [['log', 'Записи'], ['stamped', 'Погашенные марки'], ['goals', 'Цели и награды'], ['notes', 'Личные заметки и ответы'], ['weeks', 'Обзоры и фокусы']];
  const words = (c) => [c.added && `добавится ${number(c.added)}`, c.changed && `изменится ${number(c.changed)}`, c.removed && `исчезнет ${number(c.removed)}`].filter(Boolean).join(', ');
  const lost = preview.log.removed + preview.stamped.removed;
  return [
    h('ul', { class: 'rows' }, preview.now && side('Сейчас на устройстве', preview.now), side('В файле', preview.file)),
    preview.same ? h('p', {}, 'Файл совпадает с данными на устройстве. Загружать его не нужно.')
      : [h('h3', {}, 'Что изменится'), h('ul', { class: 'rows' }, parts.filter(([k]) => words(preview[k])).map(([k, title]) => h('li', {}, h('span', {}, title), h('span', { class: 'when' }, words(preview[k])))))],
    lost > 0 && h('p', { class: 'error' }, 'Часть записей есть только на устройстве. Если они нужны, сначала сохрани копию.'),
    error,
    !preview.same && h('button', { type: 'button', class: 'primary', id: 'import-yes', onclick: () => { const problem = ctx.restore(text); showError(error, problem); if (!problem) close(); } }, 'Заменить данные'),
    h('button', { type: 'button', class: 'choice', id: 'import-no', onclick: close }, preview.same ? 'Понятно' : 'Оставить как есть'),
  ];
}

const row = (id, title, about, act) => h('button', { type: 'button', class: 'tool', id, onclick: act }, h('strong', {}, title), h('span', { class: 'muted' }, about));

export function settingsScreen(ctx) {
  const { doc, today } = ctx;
  const last = doc.settings.lastBackupAt;
  const ago = daysWithoutBackup(doc, today);
  const error = errorLine();
  const pick = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const text = await file.text();
    event.target.value = '';
    const preview = ctx.previewImport(text);
    showError(error, preview.ok ? null : preview.message);
    if (preview.ok) ctx.openDialog('Загрузить копию?', (close) => previewBody(ctx, preview, text, close));
  };
  const { version, kept } = ctx.info;
  return h('main', { class: 'page wide' },
    h('header', { class: 'board-head' }, h('h1', {}, 'Настройки')), cols('half', [
    h('section', { class: 'stamp stack' }, h('h2', {}, 'Резервная копия'),
      h('p', {}, 'Все данные живут только на этом устройстве. Копия спасёт их, если телефон потеряется или сломается.'),
      h('p', { class: 'muted' }, last ? `Последняя копия: ${dayMonth(last)}${ago ? `, ${days(ago)} назад` : ', сегодня'}` : 'Копии ещё не было'),
      h('button', { type: 'button', class: 'primary', id: 'backup', onclick: ctx.backup }, 'Сохранить копию'),
      h('p', { class: 'muted' }, 'В файле твои цели, суммы и заметки. Храни его там, где он виден только тебе.')),
    h('section', { class: 'stamp stack' }, h('h2', {}, 'Загрузить копию'),
      h('p', {}, 'Сначала покажу, что изменится. Без твоего согласия ничего не заменю.'), error,
      h('label', { class: 'choice file' }, 'Выбрать файл копии', h('input', { type: 'file', id: 'import-file', accept: '.json,application/json', onchange: pick })))], [
    h('section', { class: 'stamp stack' }, h('h2', {}, 'Помощники'),
      row('open-report', 'Отчёт для Claude', 'Текст о твоём темпе, чтобы разобрать неделю в чате', () => reportDialog(ctx)),
      row('open-calendar', 'Напоминания', 'Файл для календаря телефона', () => calendarDialog(ctx)),
      row('open-rewards', 'Награды за линии', `Придумано ${doc.lines.filter((l) => l.reward).length} из ${doc.lines.length}`, () => rewardsForm(ctx)),
      row('open-answers', 'Ответы на вопросы', 'Правила и решения по целям', () => answersDialog(ctx))),
    h('section', { class: 'stamp stack' }, h('h2', {}, 'Вид'),
      h('div', { class: 'themes', role: 'group', 'aria-label': 'Тема' }, [['auto', 'Как на устройстве'], ['light', 'Светлая'], ['dark', 'Тёмная']].map(([id, title]) => h('button', { type: 'button', class: 'choice small', id: `theme-${id}`, 'aria-pressed': String((doc.settings.theme ?? 'auto') === id), onclick: () => ctx.setTheme(id) }, title)))),
    h('section', { class: 'stamp stack' }, h('h2', {}, 'Приложение'), installHelp(ctx),
      h('ul', { class: 'rows' },
        h('li', {}, h('span', {}, 'Открывается без интернета'), h('strong', {}, version ? 'да' : 'пока нет')),
        h('li', {}, h('span', {}, 'Данные защищены от очистки браузером'), h('strong', {}, kept ? 'да' : 'не подтверждено')),
        version && h('li', {}, h('span', {}, 'Версия'), h('span', { class: 'muted' }, version))))]));
}
