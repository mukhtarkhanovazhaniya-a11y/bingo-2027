// Строки записей: текст и кнопки «Исправить» и «Удалить» с подтверждением.
import { h } from './dom.js';
import { number, plural } from './text.js';

const FIELD_SKIP = ['статус', 'дата следующего шага', 'ссылка'];
export function entryText({ goal, entry }) {
  const { kind, value } = entry;
  // У строк таблиц много полей, показываем только главные.
  const short = { table: ['вуз', 'программа'], pipeline: ['компания', 'статус'] }[goal.type];
  if (short) return short.map((f) => entry.fields?.[f]).filter(Boolean).join(', ') || 'записано';
  const extra = Object.entries(entry.fields ?? {}).filter(([k, v]) => kind !== 'lab' && typeof v === 'string' && v && !FIELD_SKIP.includes(k)).map(([, v]) => v).join(', ');
  const main = {
    mark: () => (value ? 'да' : 'нет'),
    minutes: () => plural(value, 'минута', 'минуты', 'минут'),
    week: () => (value ? 'неделя записана' : 'неделя не записана'),
    deposit: () => `+${number(value)} ₸`, withdrawal: () => `−${number(value)} ₸`, income: () => `доход ${number(value)} ₸`,
    step: () => `шаг «${value}»`, prerequisite: () => goal.prerequisite, exam: () => `${entry.fields?.official ? 'официальный' : 'пробный'} балл ${value.toFixed(1)}`, lab: () => 'результаты внесены',
  }[kind]?.();
  return [main, extra].filter(Boolean).join(', ') || 'записано';
}

// Первое нажатие спрашивает, второе выполняет.
export function confirmButton(ctx, { id, label, name, yes, keep = 'Оставить', act }) {
  const button = (bid, text, onclick, props = {}) => h('button', { type: 'button', class: 'link', id: bid, onclick, ...props }, text);
  return ctx.confirm === id
    ? [button(`keep-${id}`, keep, () => ctx.set({ confirm: null }, `ask-${id}`)), button(`yes-${id}`, h('strong', {}, yes), act)]
    : button(`ask-${id}`, label, () => ctx.set({ confirm: id }, `keep-${id}`), { 'aria-label': name });
}

export const deleteButtons = (ctx, item) => confirmButton(ctx, {
  id: item.entry.id, label: 'Удалить', name: `Удалить: ${entryText(item)}`, yes: 'Да, удалить', act: () => ctx.remove(item.entry.id),
});
