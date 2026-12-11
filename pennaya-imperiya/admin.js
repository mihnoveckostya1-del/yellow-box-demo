import { $, api, button, labels, localTime, message, money, node, orderNumber, pagesDemo, renderSite, statuses } from './common.js';

const login = $('#login-section');
const dashboard = $('#dashboard');
const feedback = $('#admin-feedback');
const orders = $('#orders');
const productForm = $('#product-form');
const siteForm = $('#site-form');
let tab = 'orders';
let refreshTimer;
let ordersVersion;

function showLogin() {
  clearInterval(refreshTimer);
  login.hidden = false;
  dashboard.hidden = true;
  $('#logout').hidden = true;
}

async function loadPanel() {
  await loadOrders(true);
  login.hidden = true;
  dashboard.hidden = false;
  $('#logout').hidden = pagesDemo;
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    if (tab === 'orders' && !document.hidden && !orders.contains(document.activeElement)) {
      loadOrders().catch(report);
    }
  }, 5000);
}

function report(error) {
  feedback.textContent = message(error);
  if (error.status === 401) showLogin();
}

async function loadOrders(force = false) {
  const data = await api('/api/admin/orders');
  const version = JSON.stringify(data);
  if (!force && version === ordersVersion) return;
  ordersVersion = version;
  orders.replaceChildren();
  if (!data.length) orders.append(node('p', 'notice', 'Заказов пока нет.'));
  for (const order of data) {
    const article = node('article', 'paper admin-order');
    const top = node('div', 'order-head');
    const name = node('div');
    name.append(node('h3', '', 'Заказ ' + orderNumber(order.id)), node('time', 'muted', localTime(order.createdAt)));
    const choice = node('select', 'order-select');
    choice.setAttribute('aria-label', 'Статус заказа ' + orderNumber(order.id));
    for (const [value, text] of Object.entries(statuses)) {
      const option = node('option', '', value === 'new' ? 'Новый' : text);
      option.value = value;
      choice.append(option);
    }
    choice.value = order.status;
    choice.addEventListener('change', async () => {
      choice.disabled = true;
      try {
        await api('/api/admin/orders/' + order.id, 'PATCH', { status: choice.value });
        feedback.textContent = 'Статус сохранён.';
        ordersVersion = '';
        order.status = choice.value;
      } catch (error) {
        choice.value = order.status;
        report(error);
      } finally {
        choice.disabled = false;
      }
    });
    top.append(name, choice);
    const contents = node('ul', 'receipt-list');
    for (const item of order.items) {
      const line = node('li');
      line.append(node('span', '', `${item.name} · ${item.size} × ${item.quantity}`), node('strong', '', money(item.price * item.quantity)));
      contents.append(line);
    }
    article.append(top, contents);
    if (order.comment) article.append(node('p', 'comment', 'Комментарий: ' + order.comment));
    article.append(node('p', 'admin-total', 'Итого ' + money(order.total)));
    orders.append(article);
  }
}

async function loadProducts() {
  const products = await api('/api/admin/products');
  const listing = $('#admin-products');
  listing.replaceChildren();
  for (const item of products) {
    const row = node('article', 'paper admin-product');
    const info = node('div');
    const details = [labels[item.category], item.size, money(item.price), item.active ? 'В меню' : 'Скрыто'];
    info.append(node('h3', '', item.name), node('p', 'muted', details.join(' · ')));
    row.append(info, button('Изменить', 'button tiny', () => editProduct(item)));
    listing.append(row);
  }
}

function editProduct(product) {
  productForm.reset();
  $('#product-title').textContent = product ? 'Изменить позицию' : 'Новая позиция';
  productForm.elements.productId.value = product?.id || '';
  if (product) {
    for (const field of ['name', 'category', 'size', 'price', 'description']) productForm.elements[field].value = product[field];
    productForm.elements.active.checked = product.active;
  }
  productForm.hidden = false;
  productForm.elements.name.focus();
}

async function loadSite() {
  const { site } = await api('/api/catalog');
  renderSite(site);
  for (const field of ['name', 'title', 'description', 'address', 'hours', 'phone']) siteForm.elements[field].value = site[field];
  siteForm.elements.sampleMenu.checked = site.sampleMenu;
}

async function switchTab(selected) {
  tab = selected;
  feedback.textContent = '';
  for (const control of document.querySelectorAll('[data-tab]')) control.setAttribute('aria-pressed', control.dataset.tab === tab);
  for (const section of document.querySelectorAll('[data-panel]')) section.hidden = section.dataset.panel !== tab;
  try {
    if (tab === 'catalog') await loadProducts();
    else if (tab === 'site') await loadSite();
    else await loadOrders();
  } catch (error) { report(error); }
}

for (const tabButton of document.querySelectorAll('[data-tab]')) {
  tabButton.addEventListener('click', () => switchTab(tabButton.dataset.tab));
}
$('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    await api('/api/admin/login', 'POST', { password: form.elements.password.value });
    form.reset();
    await loadPanel();
    feedback.textContent = '';
  } catch (error) { report(error); }
});
$('#logout').addEventListener('click', async () => {
  try {
    await api('/api/admin/logout', 'POST');
    showLogin();
    feedback.textContent = '';
  } catch (error) { report(error); }
});
$('#refresh').addEventListener('click', () => loadOrders(true).catch(report));
$('#new-product').addEventListener('click', () => editProduct(null));
$('#cancel-edit').addEventListener('click', () => {
  productForm.hidden = true;
  $('#new-product').focus();
});
productForm.addEventListener('submit', async event => {
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(productForm));
  const { productId, ...product } = fields;
  product.price = Number(product.price);
  product.active = productForm.elements.active.checked;
  try {
    await api('/api/admin/products' + (productId ? '/' + productId : ''), productId ? 'PUT' : 'POST', product);
    productForm.hidden = true;
    await loadProducts();
    feedback.textContent = 'Позиция сохранена.';
  } catch (error) { report(error); }
});
siteForm.addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const fields = Object.fromEntries(new FormData(siteForm));
    fields.sampleMenu = siteForm.elements.sampleMenu.checked;
    await api('/api/admin/site', 'PUT', fields);
    renderSite(fields);
    feedback.textContent = 'Настройки сохранены.';
  } catch (error) { report(error); }
});
$('#guest-link').addEventListener('click', async () => {
  try {
    const link = await api('/api/admin/guest-link', 'POST');
    const url = new URL(link.path, location.origin).href;
    $('#guest-url').value = url;
    $('#open-guest').href = url;
    $('#guest-result').hidden = false;
    $('#guest-feedback').textContent = 'Действует до ' + localTime(link.expires) + '.';
  } catch (error) { report(error); }
});
$('#copy-guest').addEventListener('click', async () => {
  const input = $('#guest-url');
  try {
    await navigator.clipboard.writeText(input.value);
    $('#guest-feedback').textContent = 'Ссылка скопирована.';
  } catch {
    input.select();
    $('#guest-feedback').textContent = 'Скопируйте выделенную ссылку.';
  }
});
loadPanel().then(() => feedback.textContent = '').catch(error => {
  if (error.status === 401) {
    showLogin();
    feedback.textContent = '';
  } else report(error);
});
