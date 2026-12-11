import { $, api, button, labels, message, money, node, pagesDemo, receiptUrl, renderSite } from './common.js';

const products = $('#products');
const filters = $('#filters');
const cart = $('#cart');
const checkout = $('#checkout');
const feedback = $('#checkout-feedback');
const comment = $('#comment');
const search = new URLSearchParams(location.search);
const stored = sessionStorage.getItem('bar-last-order');
if (stored && /^[a-f0-9-]{36}$/i.test(stored)) {
  $('#latest').href = receiptUrl(stored);
  $('#latest').hidden = false;
}

let menu = [];
let canOrder = false;
let allowAlcohol = false;
let category = 'all';
let requestKey = null;
const basket = new Map();
try {
  for (const pair of JSON.parse(sessionStorage.getItem('bar-basket') || '[]')) {
    if (Array.isArray(pair) && Number.isSafeInteger(pair[0]) && Number.isInteger(pair[1]) && pair[1] > 0 && pair[1] <= 20) {
      basket.set(pair[0], pair[1]);
    }
  }
} catch { sessionStorage.removeItem('bar-basket'); }
comment.value = (sessionStorage.getItem('bar-comment') || '').slice(0, 400);
requestKey = sessionStorage.getItem('bar-request-key');

function resetRequest() {
  requestKey = null;
  sessionStorage.removeItem('bar-request-key');
}

async function loadMenu() {
  const data = await api('/api/catalog');
  menu = data.products;
  allowAlcohol = data.allowAlcohol;
  const previous = basket.size;
  const orderable = menu.filter(item => allowAlcohol || item.category !== 'beer');
  for (const id of basket.keys()) if (!orderable.some(item => item.id === id)) basket.delete(id);
  if (previous !== basket.size) resetRequest();
  canOrder = data.canOrder;
  renderSite(data.site);
  document.title = data.site.name + ' · Меню';
  $('#site-title').textContent = data.site.title;
  $('#site-description').textContent = data.site.description;
  const details = [data.site.address, data.site.hours].filter(Boolean).join(' · ');
  $('#site-details').textContent = details;
  $('#site-details').hidden = !details;
  $('#site-map').href = data.site.sourceUrl;
  const phone = $('#site-phone');
  phone.hidden = !data.site.phone;
  if (data.site.phone) {
    phone.textContent = data.site.phone;
    phone.href = 'tel:' + data.site.phone.replace(/[^+\d]/g, '');
  }
  $('#demo-label').hidden = !data.site.sampleMenu;
  const visit = $('#visit-status');
  visit.hidden = canOrder;
  if (!canOrder) visit.textContent = search.has('visit')
    ? 'Ссылка для заказа истекла. Попросите сотрудника дать вам новую.'
    : 'В зале попросите у сотрудника ссылку, чтобы отправить заказ.';
  $('#cart-open').hidden = !canOrder;
  renderMenu();
  renderCart();
}

function renderMenu() {
  filters.replaceChildren();
  for (const [value, text] of [['all', 'Всё меню'], ...Object.entries(labels)]) {
    if (value !== 'all' && !menu.some(item => item.category === value)) continue;
    const filter = button(text, 'filter', () => {
      category = value;
      renderMenu();
      filters.querySelector(`[data-category="${value}"]`).focus();
    });
    filter.setAttribute('aria-pressed', category === value);
    filter.dataset.category = value;
    filters.append(filter);
  }
  if (category !== 'all' && !menu.some(item => item.category === category)) {
    category = 'all';
    filters.firstElementChild.setAttribute('aria-pressed', 'true');
  }
  const visible = category === 'all' ? menu : menu.filter(item => item.category === category);
  products.replaceChildren();
  for (const product of visible) {
    const article = node('article', 'product');
    const meta = node('p', 'product-meta', labels[product.category] + ' · ' + product.size);
    const title = node('h3', '', product.name);
    const line = node('div', 'product-bottom');
    line.append(node('strong', 'price', money(product.price)));
    if (canOrder && (allowAlcohol || product.category !== 'beer')) {
      const add = button('В корзину', 'button tiny', () => change(product, 1));
      add.setAttribute('aria-label', 'В корзину: ' + product.name);
      line.append(add);
    } else if (canOrder && product.category === 'beer') {
      line.append(node('span', 'muted', 'У сотрудника'));
    }
    article.append(meta, title, node('p', 'product-description', product.description), line);
    products.append(article);
  }
  if (!visible.length) products.append(node('p', 'muted', 'В меню пока нет позиций.'));
}

function change(product, delta) {
  const count = (basket.get(product.id) || 0) + delta;
  if (count > 20) {
    $('#announcement').textContent = 'Максимум 20 порций одной позиции.';
    return;
  }
  if (count <= 0) basket.delete(product.id);
  else basket.set(product.id, count);
  resetRequest();
  feedback.textContent = '';
  $('#announcement').textContent = count ? product.name + ' в корзине: ' + count : product.name + ' удалён из корзины';
  renderCart();
}

function renderCart() {
  const focused = document.activeElement?.dataset.cartControl;
  const lines = $('#cart-items');
  lines.replaceChildren();
  let total = 0;
  let count = 0;
  for (const product of menu) {
    const quantity = basket.get(product.id) || 0;
    if (!quantity) continue;
    total += quantity * product.price;
    count += quantity;
    const row = node('div', 'cart-row');
    const info = node('div', 'cart-info');
    info.append(node('strong', '', product.name), node('small', 'muted', product.size + ' · ' + money(product.price)));
    const stepper = node('div', 'stepper');
    const minus = button('−', 'button tiny', () => change(product, -1));
    const plus = button('+', 'button tiny', () => change(product, 1));
    minus.setAttribute('aria-label', 'Уменьшить количество: ' + product.name);
    plus.setAttribute('aria-label', 'Увеличить количество: ' + product.name);
    minus.dataset.cartControl = product.id + '-minus';
    plus.dataset.cartControl = product.id + '-plus';
    plus.disabled = quantity >= 20;
    stepper.append(minus, node('span', '', String(quantity)), plus);
    row.append(info, stepper, node('strong', 'cart-price', money(product.price * quantity)));
    lines.append(row);
  }
  if (!count) lines.append(node('p', 'muted', 'Корзина пуста. Добавьте что-нибудь из меню.'));
  $('#cart-count').textContent = count;
  $('#cart-total').textContent = money(total);
  checkout.hidden = count === 0;
  sessionStorage.setItem('bar-basket', JSON.stringify([...basket]));
  if (focused && cart.open) (lines.querySelector(`[data-cart-control="${focused}"]:not(:disabled)`) || $('#cart-close')).focus();
}

$('#cart-open').addEventListener('click', () => cart.showModal());
$('#cart-close').addEventListener('click', () => cart.close());
comment.addEventListener('input', () => {
  sessionStorage.setItem('bar-comment', comment.value);
  resetRequest();
});
checkout.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = $('button[type=submit]', checkout);
  if (submit.disabled) return;
  submit.disabled = true;
  feedback.textContent = 'Отправляем заказ…';
  requestKey ||= crypto.randomUUID();
  sessionStorage.setItem('bar-request-key', requestKey);
  try {
    const items = menu.filter(item => basket.has(item.id)).map(item => ({ id: item.id, quantity: basket.get(item.id), price: item.price }));
    const order = await api('/api/orders', 'POST', { items, key: requestKey, comment: comment.value });
    sessionStorage.setItem('bar-last-order', order.token);
    sessionStorage.removeItem('bar-basket');
    sessionStorage.removeItem('bar-comment');
    resetRequest();
    location.assign(receiptUrl(order.token));
  } catch (error) {
    if (error.status === 409) {
      resetRequest();
      try { await loadMenu(); } catch { /* Keep the original error visible. */ }
    }
    if (checkout.hidden) {
      const warning = node('p', 'feedback', message(error));
      warning.setAttribute('role', 'status');
      $('#cart-items').append(warning);
    } else {
      feedback.textContent = message(error);
    }
  } finally {
    submit.disabled = false;
  }
});
loadMenu().catch(error => products.replaceChildren(node('p', 'notice', message(error))));
