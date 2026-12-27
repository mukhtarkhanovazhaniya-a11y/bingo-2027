// Окна из настроек: напоминания, отчёт и ответы на вопросы.
import { calendarFile, DEFAULT_TIMES, reminders } from '../logic/calendar.js';
import { setAnswer } from '../logic/doc.js';
import { buildReport } from '../logic/report.js';
import { goalName } from '../logic/today.js';
import { saveFile } from './device.js';
import { h } from './dom.js';
import { errorLine, showError } from './note-form.js';
import { plural } from './text.js';

const EVENTS = [['mark', 'Отметить день', 'каждый день'], ['phone', 'Телефон на зарядку', 'каждый день'], ['review', 'Обзор недели', 'по воскресеньям'], ['monthly', 'Дела месяца', '20-го числа'], ['deadlines', 'Сроки и экзамен', 'за 30 и 7 дней']];

export function calendarDialog(ctx) {
  const saved = ctx.fresh().settings.calendar ?? { times: DEFAULT_TIMES, named: false };
  ctx.openDialog('Напоминания', () => {
    const error = errorLine();
    const submit = async (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      const times = Object.fromEntries(EVENTS.map(([id]) => [id, d.has(`on:${id}`) ? d.get(id) : '']));
      const named = d.has('named');
      const events = reminders(ctx.doc, { times, today: ctx.today, named });
      if (!events.length) return showError(error, 'Выбери хотя бы одно напоминание');
      showError(error, null);
      const text = calendarFile(events, new Date());
      const ok = await saveFile('bingo-2027.ics', text, 'text/calendar');
      if (ok) ctx.quiet((doc) => ({ ...doc, settings: { ...doc.settings, calendar: { times, named } } }));
      showError(error, ok ? `Файл готов: ${plural(events.length, 'напоминание', 'напоминания', 'напоминаний')}. Открой его на телефоне и добавь в календарь` : 'Файл не сохранён');
    };
    return h('form', { class: 'stack', onsubmit: submit },
      h('p', {}, 'Трекер создаст файл для календаря телефона. Если поменяешь время, сначала удали старые напоминания из календаря, иначе они могут повториться.'),
      EVENTS.map(([id, title, when]) => h('div', { class: 'event' },
        h('label', { class: 'check' }, h('input', { type: 'checkbox', name: `on:${id}`, checked: Boolean(saved.times[id]) }), h('span', {}, title, h('span', { class: 'item muted' }, when))),
        h('input', { type: 'time', name: id, 'aria-label': `Время: ${title}`, value: saved.times[id] || DEFAULT_TIMES[id] }))),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'named', checked: saved.named }), h('span', {}, 'Писать названия целей', h('span', { class: 'item muted' }, 'Календарь может отправлять события в интернет, например в Google. Без названий там будет только «дела месяца» или «срок цели».'))),
      error, h('button', { type: 'submit', class: 'primary' }, 'Скачать файл'));
  });
}

export function reportDialog(ctx) {
  ctx.openDialog('Отчёт для Claude', () => {
    const options = { labs: false, money: false };
    const area = h('textarea', { class: 'report', readonly: true, id: 'report-text', 'aria-label': 'Текст отчёта' });
    const status = h('p', { role: 'status', class: 'muted' }, 'Скопируй и вставь в чат с Claude.');
    const fill = () => { area.value = buildReport(ctx.doc, ctx.today, options); };
    const box = (key, title) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name: key, onchange: (e) => { options[key] = e.target.checked; fill(); status.textContent = 'Текст изменился, скопируй заново.'; } }), h('span', {}, title));
    const copy = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(area.value); ok = true; } catch { area.focus(); area.select(); try { ok = document.execCommand('copy'); } catch { /* скопирует вручную */ } }
      status.textContent = ok ? '✓ Скопировано. Вставь в чат с Claude.' : 'Не получилось скопировать само. Выдели текст и скопируй вручную.';
    };
    fill();
    return h('div', { class: 'stack' }, h('p', {}, 'Вот всё, что попадёт в чат. Анализы и суммы появятся, только если поставить галочки.'), box('labs', 'Включить анализы'), box('money', 'Включить суммы денег'), area, status, h('button', { type: 'button', class: 'primary', id: 'copy-report', onclick: copy }, 'Скопировать'));
  });
}

export function answersDialog(ctx) {
  const goals = ctx.doc.goals.filter((g) => g.openQuestion && typeof ctx.doc.answers[g.id] !== 'number');
  ctx.openDialog('Ответы на вопросы', (close) => {
    const error = errorLine();
    return h('form', { class: 'stack', onsubmit: (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      const problem = ctx.change((doc) => goals.reduce((next, g) => {
        const text = d.get(g.id).trim();
        return text && text !== String(doc.answers[g.id] ?? '') ? setAnswer(next, g.id, text) : next;
      }, doc), 'Ответы сохранены');
      showError(error, problem);
      if (!problem) close();
    } }, goals.map((g) => h('label', {}, goalName(g), h('span', { class: 'muted plain' }, g.openQuestion.ask), h('textarea', { name: g.id, maxlength: 500, value: ctx.doc.answers[g.id] ?? '' }))),
    h('p', { class: 'muted' }, 'Числа и суммы вписываются в карточке цели.'), error, h('button', { type: 'submit', class: 'primary' }, 'Сохранить'));
  });
}
