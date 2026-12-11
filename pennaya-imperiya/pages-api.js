import { examples, initialSite, sourceUrl } from './catalog-seed.js';

const storageKey = 'pennaya-imperiya-pages-v1:' + new URL('.', import.meta.url).pathname;
const allowedStatuses = ['new', 'accepted', 'ready', 'served', 'cancelled'];

function state() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved) return saved;
  } catch {
    throw fail(503, 'Разрешите браузеру хранить данные для этого сайта.');
  }
  return {
    site: { ...initialSite, description: 'Посмотрите меню, соберите заказ и попробуйте демо-панель.' },
    products: examples.map(([category, name, description, size, price], index) => ({
      id: index + 1, category, name, description, size, price, active: true
    })),
    orders: [],
    nextOrder: 1
  };
}

function save(data) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch {
    throw fail(503, 'Браузер не смог сохранить изменения. Проверьте настройки хранилища.');
  }
}

function fail(status, message) {
  return Object.assign(new Error(message), { status });
}

function orderView({ key, ...order }) {
  return order;
}

function handle(path, method, body) {
  const data = state();
  if (method === 'GET') {
    if (path === '/api/catalog') {
      return {
        site: { ...data.site, sourceUrl, sampleMenu: true },
        products: data.products.filter(product => product.active), canOrder: true, allowAlcohol: true
      };
    }
    if (path === '/api/admin/orders') return data.orders.map(orderView);
    if (path === '/api/admin/products') return data.products;
    if (path.startsWith('/api/orders/')) {
      const order = data.orders.find(item => item.token === path.slice('/api/orders/'.length));
      if (!order) throw fail(404, 'Этот демо-заказ доступен в браузере, где его создали.');
      return orderView(order);
    }
  }
  if (method === 'POST' && path === '/api/orders') {
    const duplicate = data.orders.find(order => order.key === body.key);
    if (duplicate) return orderView(duplicate);
    if (!Array.isArray(body.items) || !body.items.length) throw fail(400, 'Корзина пуста.');
    const items = body.items.map(({ id, quantity, price }) => {
      const product = data.products.find(entry => entry.id === id && entry.active);
      if (!product || product.price !== price) throw fail(409, 'Цена или наличие изменились. Проверьте корзину.');
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw fail(400, 'Проверьте количество позиций.');
      return { name: product.name, size: product.size, price, quantity };
    });
    const order = {
      id: data.nextOrder++, token: crypto.randomUUID(), key: body.key, items,
      total: items.reduce((total, item) => total + item.price * item.quantity, 0),
      comment: body.comment.trim().slice(0, 400), status: 'new', createdAt: new Date().toISOString()
    };
    data.orders.unshift(order);
    save(data);
    return orderView(order);
  }
  if (method === 'PATCH' && path.startsWith('/api/admin/orders/')) {
    const order = data.orders.find(item => item.id === Number(path.split('/').at(-1)));
    if (!order || !allowedStatuses.includes(body.status)) throw fail(400, 'Выберите действительный статус.');
    order.status = body.status;
    save(data);
    return { ok: true };
  }
  if (method === 'POST' && path === '/api/admin/products') {
    const id = Math.max(0, ...data.products.map(product => product.id)) + 1;
    data.products.push({ ...body, id });
    save(data);
    return { ok: true };
  }
  if (method === 'PUT' && path.startsWith('/api/admin/products/')) {
    const id = Number(path.split('/').at(-1));
    const index = data.products.findIndex(item => item.id === id);
    if (index < 0) throw fail(404, 'Позиция не найдена.');
    data.products[index] = { ...body, id };
    save(data);
    return { ok: true };
  }
  if (method === 'PUT' && path === '/api/admin/site') {
    data.site = { ...body, sampleMenu: true };
    save(data);
    return { ok: true };
  }
  throw fail(404, 'В демоверсии это действие недоступно.');
}

export async function demoApi(path, method, body) {
  if (method !== 'GET' && navigator.locks) {
    return navigator.locks.request(storageKey, () => handle(path, method, body));
  }
  return handle(path, method, body);
}
