// Файл напоминаний .ics для календаря телефона.
// Время местное, без часового пояса: 21:30 останется 21:30 и в поездке.
import { addDays, monthOf, weekStart } from './dates.js';
import { dueDay } from './pace.js';
import { goalName, yearEnd, yearStart } from './today.js';

export const DEFAULT_TIMES = { phone: '23:15', mark: '21:30', review: '19:00', monthly: '12:00', deadlines: '10:00' };
export const isTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

const escape = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const stampOf = (day, time) => `${day.replaceAll('-', '')}T${time.replace(':', '')}00`;

// По стандарту строка не длиннее 75 байт, продолжение начинается с пробела.
function fold(line) {
  const size = (s) => new TextEncoder().encode(s).length;
  const out = [];
  let part = '';
  for (const ch of line) {
    if (size(part + ch) > (out.length ? 74 : 75)) { out.push(part); part = ''; }
    part += ch;
  }
  return [...out, part].join('\r\n ');
}

// Список событий. named: писать ли названия целей.
export function reminders(doc, { times, today, named = false }) {
  const first = today > yearStart(doc) ? today : yearStart(doc);
  const last = yearEnd(doc);
  if (first > last) return [];
  const list = [];
  const on = (key) => isTime(times[key] ?? '');
  const until = (key) => `;UNTIL=${stampOf(last, times[key])}`;
  if (on('mark')) list.push({ id: 'mark', day: first, time: times.mark, title: 'Бинго: отметить день', rule: `FREQ=DAILY${until('mark')}` });
  if (on('phone')) list.push({ id: 'phone', day: first, time: times.phone, title: 'Телефон на зарядку', rule: `FREQ=DAILY${until('phone')}` });
  if (on('review')) {
    let sunday = addDays(weekStart(first), 6);
    if (addDays(sunday, -6) < yearStart(doc)) sunday = addDays(sunday, 7); // первая неделя года неполная
    if (sunday <= last) list.push({ id: 'review', day: sunday, time: times.review, title: 'Бинго: обзор недели', rule: `FREQ=WEEKLY;BYDAY=SU${until('review')}` });
  }
  const open = (g) => !g.released && !doc.stamped.some((s) => s.goalId === g.id);
  const monthly = doc.goals.filter((g) => ['monthly', 'monthly_money'].includes(g.type) && open(g));
  if (on('monthly') && monthly.length) {
    const day = `${monthOf(first)}-20` >= first ? `${monthOf(first)}-20` : `${monthOf(addDays(`${monthOf(first)}-28`, 4))}-20`;
    if (day <= last) list.push({ id: 'monthly', day, time: times.monthly, title: named ? `Бинго: ${monthly.map(goalName).join('; ')}` : 'Бинго: дела месяца', rule: `FREQ=MONTHLY;BYMONTHDAY=20${until('monthly')}` });
  }
  if (on('deadlines')) {
    const add = (goal, id, due, before, text) => {
      const day = addDays(due, -before);
      if (day >= first) list.push({ id: `${id}-${goal.id}-${before}`, day, time: times.deadlines, title: `Бинго: ${text}${named ? `, ${goalName(goal)}` : ''}` });
    };
    for (const g of doc.goals.filter(open)) {
      if (dueDay(g) < addDays(last, -7)) { add(g, 'due', dueDay(g), 30, 'до срока цели 30 дней'); add(g, 'due', dueDay(g), 7, 'до срока цели 7 дней'); }
      const exam = doc.notes[g.id]?.examDay;
      if (exam) { add(g, 'exam', exam, 7, 'до экзамена 7 дней'); add(g, 'exam', exam, 1, 'завтра экзамен'); }
    }
  }
  return list;
}

export function calendarFile(events, now) {
  const two = (n) => String(n).padStart(2, '0');
  const made = `${now.getUTCFullYear()}${two(now.getUTCMonth() + 1)}${two(now.getUTCDate())}T${two(now.getUTCHours())}${two(now.getUTCMinutes())}${two(now.getUTCSeconds())}Z`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//bingo-2027//RU', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of events) lines.push('BEGIN:VEVENT', `UID:${e.id}@bingo-2027`, `DTSTAMP:${made}`, `DTSTART:${stampOf(e.day, e.time)}`, 'DURATION:PT10M',
    ...(e.rule ? [`RRULE:${e.rule}`] : []), `SUMMARY:${escape(e.title)}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${escape(e.title)}`, 'END:VALARM', 'END:VEVENT');
  return `${[...lines, 'END:VCALENDAR'].map(fold).join('\r\n')}\r\n`;
}
