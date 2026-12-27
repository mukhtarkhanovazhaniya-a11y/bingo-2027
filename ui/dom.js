// Создание элементов. Текст всегда вставляется как текст, а не как разметка.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'value') el.value = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

// Две колонки на широком экране. На телефоне обёрток как будто нет, порядок тот же.
export const cols = (kind, ...groups) => {
  const full = groups.map((g) => g.flat(Infinity).filter(Boolean)).filter((g) => g.length);
  return h('div', { class: `cols ${kind} ${full.length < 2 ? 'one' : ''}` }, full.map((g) => h('div', { class: 'col' }, g)));
};

// Картинка рядом с подписью, поэтому для чтеца экрана она лишняя.
export const art = (goal) => h('img', { class: 'art', src: goal.stamp?.art ?? 'art/books.svg', alt: '', width: 128, height: 96 });
