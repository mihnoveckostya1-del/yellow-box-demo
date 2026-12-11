import { $, api, message, money, node, orderNumber, pagesDemo, renderSite, statuses } from './common.js';

const token = pagesDemo ? location.hash.slice(1) : location.pathname.split('/').at(-1);
const status = $('#order-status');
let lastStatus;
let timer;

async function refresh() {
  try {
    const order = await api('/api/orders/' + token);
    if (lastStatus === undefined) {
      $('#order-title').textContent = 'Заказ ' + orderNumber(order.id);
      document.title = $('#order-title').textContent;
      $('#order-details').hidden = false;
      $('#order-total').textContent = money(order.total);
      const items = $('#order-items');
      for (const item of order.items) {
        const row = node('li');
        row.append(node('span', '', `${item.name} · ${item.size} × ${item.quantity}`), node('strong', '', money(item.price * item.quantity)));
        items.append(row);
      }
      if (order.comment) {
        $('#order-comment').textContent = 'Комментарий: ' + order.comment;
        $('#order-comment').hidden = false;
      }
    }
    if (lastStatus !== order.status || status.className !== 'status') {
      status.className = 'status';
      status.textContent = pagesDemo && order.status === 'new' ? 'Демо-заказ создан' : statuses[order.status];
      const text = pagesDemo ? 'Статус этого заказа можно изменить в демо-панели.' : order.status === 'ready'
        ? 'Покажите номер заказа сотруднику.'
        : 'Номер поможет сотруднику найти ваш заказ. Оплата на месте.';
      $('#order-hint').textContent = ['served', 'cancelled'].includes(order.status) ? '' : text;
      lastStatus = order.status;
    }
    if (['served', 'cancelled'].includes(order.status)) clearInterval(timer);
  } catch (error) {
    status.className = 'feedback';
    status.textContent = message(error);
    if (error.status === 404) clearInterval(timer);
  }
}

$('#copy-order').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('#copy-result').textContent = 'Ссылка скопирована.';
  } catch {
    $('#copy-result').textContent = 'Скопируйте ссылку из адресной строки.';
  }
});
timer = setInterval(refresh, 5000);
refresh();
api('/api/catalog').then(({ site }) => renderSite(site)).catch(() => {});
