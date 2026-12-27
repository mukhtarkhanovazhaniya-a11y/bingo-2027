// Русские даты, числа и склонения.
import { daysBetween, weekStart } from '../logic/dates.js';

const WEEKDAYS = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const rules = new Intl.PluralRules('ru');

export const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const dayMonth = (day) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
export const weekday = (day) => WEEKDAYS[daysBetween(weekStart(day), day)];
export const fullDay = (day) => capital(`${weekday(day)}, ${dayMonth(day)}`);
export const number = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

// plural(5, 'день', 'дня', 'дней') → «5 дней»
export function plural(n, one, few, many) {
  const form = { one, few }[rules.select(n)] ?? many;
  return `${number(n)}\u00a0${form}`;
}
export const days = (n) => plural(n, 'день', 'дня', 'дней');
export const inDays = (n) => (n === 0 ? 'сегодня' : n === 1 ? 'завтра' : `через ${days(n)}`);

// «10 000» → 10000. Непонятный ввод превращается в NaN, его отклонит проверка.
export function parseNumber(text) {
  const clean = String(text).replace(/[\s\u00a0]/g, '').replace(',', '.');
  return /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : NaN;
}
