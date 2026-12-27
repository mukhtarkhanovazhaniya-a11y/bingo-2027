// Даты. День хранится строкой «ГГГГ-ММ-ДД» и не зависит от часового пояса.

const DAY_MS = 86400000;
const pad = (n) => String(n).padStart(2, '0');

// Номер дня по порядку. UTC здесь только как счётчик: летнего времени в нём нет.
function toNumber(day) {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

function fromNumber(n) {
  const d = new Date(n * DAY_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export const isDay = (s) =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fromNumber(toNumber(s)) === s;

export const addDays = (day, count) => fromNumber(toNumber(day) + count);
export const daysBetween = (from, to) => toNumber(to) - toNumber(from);

// «Сегодня» по часам устройства. До 04:00 ещё идёт вчерашний день.
export function logicalDay(now) {
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return now.getHours() < 4 ? addDays(day, -1) : day;
}

// Понедельник недели. 5 января 1970 года был понедельником, это день номер 4.
export function weekStart(day) {
  const n = toNumber(day);
  return fromNumber(n - ((((n - 4) % 7) + 7) % 7));
}

export const monthOf = (day) => day.slice(0, 7);

export function monthsBetween(from, to) {
  const [y1, m1] = from.split('-').map(Number);
  const [y2, m2] = to.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

// Дни, которые сейчас можно отметить: сегодня и 7 дней назад.
// Сон отмечается утром за прошлый вечер, поэтому его последний день это вчера.
export function fillableDays(goal, today) {
  const days = [];
  for (let back = 7; back >= (goal.logNextMorning ? 1 : 0); back--) {
    const day = addDays(today, -back);
    if (day >= goal.start && day <= goal.deadline) days.push(day);
  }
  return days;
}
