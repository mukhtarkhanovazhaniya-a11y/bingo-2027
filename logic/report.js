// Текст «Отчёт для Claude». Анализы и суммы по умолчанию не включаются.
import { weekStart } from './dates.js';
import { goalState } from './pace.js';
import { goalName, headline } from './today.js';
import { attention, focusOf } from './week.js';

const MONEY = ['savings', 'monthly_money'];
const STATUS = { warming_up: 'только началась', on_track: 'по плану', slipping: 'немного отстаёт', replan: 'сильно отстаёт', done: 'готова к гашению', released: 'отпущена', needs_target: 'число ещё не названо' };

function amount(goal, s, { money, labs }, log) {
  switch (goal.type) {
    case 'savings': return money ? `накоплено ${s.done}${goal.target ? ` из ${goal.target}` : ''} ₸` : goal.target ? `накоплено ${Math.round(s.fraction * 100)}%` : 'сумма не названа';
    case 'monthly_money': return `месяцев ${s.done} из ${goal.target}${money ? `, отложено всего ${log.filter((e) => e.goalId === goal.id && e.kind === 'deposit').reduce((a, e) => a + e.value, 0)} ₸` : ''}`;
    case 'steps': return `шагов ${s.done} из ${goal.steps.length}${s.nextStep ? `, дальше: ${s.nextStep}` : ''}`;
    case 'score': { const last = s.last; return last ? `последний ${last.fields.official ? 'официальный' : 'пробный'} балл ${last.value}, нужен ${goal.target}${goal.parts.some((p) => last.fields[p] != null) ? ` (${goal.parts.filter((p) => last.fields[p] != null).map((p) => `${p} ${last.fields[p]}`).join(', ')})` : ''}` : `результатов нет, нужен ${goal.target}`; }
    case 'labs': return labs ? goal.metrics.map((m) => { const e = log.filter((x) => x.goalId === goal.id && x.fields?.[m.id]).sort((a, b) => a.date.localeCompare(b.date)).at(-1); return `${m.name} ${e ? `${e.fields[m.id].value} ${e.fields[m.id].unit}` : 'нет данных'}, цель от ${m.min}`; }).join('; ') : '';
    default: return `${s.done}${goal.target ? ` из ${goal.target}` : ''} ${goal.unit ?? ''}`.trim();
  }
}

export function buildReport(doc, today, options = {}) {
  const { labs = false } = options;
  const hidden = (g) => g.type === 'labs' && !labs;
  const goals = doc.goals.filter((g) => !hidden(g));
  const byId = new Map(doc.goals.map((g) => [g.id, g]));
  const name = (g) => (hidden(g) ? 'цель про анализы (скрыта)' : goalName(g));
  const stamped = new Map(doc.stamped.map((s) => [s.goalId, s.date]));
  const where = headline(doc, today);
  const out = [`Отчёт из бинго-трекера, ${today}.`, 'Это мои 25 целей на год. Запас: сколько раз ещё можно пропустить и всё равно успеть.', ''];
  if (where.kind === 'before') out.push(`Год ещё не начался, до старта дней: ${where.days}.`, '');

  out.push('ТЕМП ЦЕЛЕЙ');
  for (const g of goals) {
    const s = goalState(g, doc.log, today);
    const parts = [amount(g, s, options, doc.log)];
    if (stamped.has(g.id)) parts.push(`погашена ${stamped.get(g.id)}`);
    else {
      if (STATUS[s.status]) parts.push(STATUS[s.status]);
      if (s.skipsLeft !== undefined && s.status !== 'done' && !g.released) parts.push(`запас ${s.skipsLeft}`);
      if (s.status === 'no_pace') parts.push(`дней до срока ${s.daysToDeadline}`);
    }
    out.push(`- ${name(g)}: ${parts.filter(Boolean).join('; ')}`);
  }
  if (goals.length < doc.goals.length) out.push('- Анализы: в отчёт не включены');
  if (!options.money && goals.some((g) => MONEY.includes(g.type))) out.push('(суммы денег в отчёт не включены)');

  const focus = focusOf(doc, weekStart(today));
  out.push('', 'ФОКУСЫ ЭТОЙ НЕДЕЛИ', ...(focus.length ? focus.map((f) => { const g = byId.get(f.goalId); return `- ${name(g)}${hidden(g) || !f.step ? '' : `: ${f.step}`}${f.done ? ' (сделано)' : ''}`; }) : ['- не выбраны']));

  const stuck = attention(doc, today).filter(({ goal }) => !hidden(goal));
  out.push('', 'ЧТО БУКСУЕТ', ...(stuck.length ? stuck.map(({ goal }) => `- ${goalName(goal)}${doc.notes[goal.id]?.why ? `. Зачем мне это: ${doc.notes[goal.id].why}` : ''}`) : ['- сейчас ничего']));

  const lines = doc.reviews.filter((r) => r.line).sort((a, b) => a.weekStart.localeCompare(b.weekStart)).slice(-4);
  if (lines.length) out.push('', 'СТРОКИ ПОСЛЕДНИХ НЕДЕЛЬ', ...lines.map((r) => `- неделя с ${r.weekStart}: ${r.line}`));
  out.push('', 'Помоги понять, что мешает, и предложи 3 шага на следующую неделю.');
  return out.join('\n');
}
