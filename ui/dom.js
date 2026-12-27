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

// Картинка рядом с подписью, поэтому для чтеца экрана она лишняя.
export const art = (goal) => h('img', { class: 'art', src: goal.stamp?.art ?? 'art/books.svg', alt: '', width: 128, height: 96 });
