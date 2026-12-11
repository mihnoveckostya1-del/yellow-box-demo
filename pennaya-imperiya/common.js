export const $ = (selector, root = document) => root.querySelector(selector);
export const pagesDemo = !!$('meta[name="bar-pages-demo"]');
export const receiptUrl = token => pagesDemo ? './order.html#' + token : '/order/' + token;
export const labels = { beer: 'Пиво', snacks: 'Закуски', soft: 'Безалкогольное' };
export const statuses = {
  new: 'Отправлен сотруднику', accepted: 'Принят', ready: 'Готов', served: 'Выдан', cancelled: 'Отменён'
};
const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
export const money = value => rubles.format(value);
export const orderNumber = id => '#' + String(id).padStart(3, '0');
export const localTime = value => new Intl.DateTimeFormat('ru', {
  timeZone: 'Asia/Yakutsk', dateStyle: 'short', timeStyle: 'short'
}).format(new Date(value));

export async function api(url, method = 'GET', body) {
  if (pagesDemo) {
    const { demoApi } = await import('./pages-api.js');
    return demoApi(url, method, body);
  }
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status });
  return data;
}

export function node(tag, name, content) {
  const element = document.createElement(tag);
  if (name) element.className = name;
  if (content !== undefined) element.textContent = content;
  return element;
}

export function button(text, className, action) {
  const element = node('button', className, text);
  element.type = 'button';
  element.addEventListener('click', action);
  return element;
}

export function renderSite(site) {
  for (const brand of document.querySelectorAll('[data-brand], .topbar .brand')) brand.textContent = site.name;
}

export function message(error) {
  return error.status ? error.message : 'Связь с сервером прервалась. Попробуйте ещё раз.';
}
