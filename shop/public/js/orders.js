// Order history page: confirmation banner, thumbnails, status badges, reorder action.
(function () {
  const content = document.getElementById('content');
  const subtitle = document.getElementById('orders-subtitle');
  let loadedOrders = [];

  function orderCard(o) {
    const when = new Date(o.created_at.replace(' ', 'T') + 'Z').toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    return `
      <section class="panel order">
        <div class="order-head">
          <div class="order-meta">
            <div><span class="order-meta-label">Order</span><span class="order-meta-val tabular">#${o.id}</span></div>
            <div><span class="order-meta-label">Placed on</span><span class="order-meta-val">${esc(when)}</span></div>
            <div><span class="order-meta-label">Total</span><span class="order-meta-val tabular">${money(o.total)}</span></div>
          </div>
          <span class="pill pill-ok"><span class="status-dot" aria-hidden="true"></span>${esc(o.status)}</span>
        </div>
        <div class="order-body">
          ${o.items.map((i) => `
            <div class="order-item-row">
              <img src="${esc(productImgSrc(i))}" alt="${esc(i.name)}" width="56" height="42">
              <div>
                <a href="/product.html?id=${i.product_id}"><strong>${esc(i.name)}</strong></a>
                <div class="muted xs-text tabular">Qty ${i.quantity} &times; ${money(i.unit_price)}</div>
              </div>
              <strong class="tabular">${money(i.unit_price * i.quantity)}</strong>
            </div>`).join('')}
          <div class="order-foot">
            <div class="order-ship">
              <strong>Deliver to:</strong> ${esc(o.ship_name)}, ${esc(o.ship_address)}, ${esc(o.ship_city)} ${esc(o.ship_pincode)} &middot; ${esc(o.ship_phone)}
              <div class="xs-text mt-2">Shipping: ${o.shipping_fee ? money(o.shipping_fee) : 'Free'} &middot; Subtotal: ${money(o.subtotal)}</div>
            </div>
            <button class="btn secondary small" type="button" data-reorder="${o.id}">Reorder items</button>
          </div>
        </div>
      </section>`;
  }

  content.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-reorder]');
    if (!btn) return;
    const order = loadedOrders.find((o) => o.id === Number(btn.dataset.reorder));
    if (!order) return;
    btn.disabled = true;
    try {
      let added = 0;
      for (const item of order.items) {
        const p = await API.get('/api/products/' + item.product_id).catch(() => null);
        if (p && p.stock > 0 && Cart.add(p.id, Math.min(item.quantity, p.stock), p.stock)) added++;
      }
      if (added > 0) {
        toast(`Added ${added} item${added === 1 ? '' : 's'} to your cart`);
        setTimeout(() => { location.href = '/cart.html'; }, 450);
      } else {
        toast('These items are currently out of stock');
      }
    } finally {
      btn.disabled = false;
    }
  });

  (async () => {
    const user = await initPage();
    if (!user) { location.href = '/login.html?next=' + encodeURIComponent('/orders.html'); return; }

    const placed = new URLSearchParams(location.search).get('placed');
    if (placed && /^\d+$/.test(placed)) {
      document.getElementById('banner').innerHTML = `
        <div class="msg ok">
          <span><strong>Order #${esc(placed)} confirmed!</strong> Thank you for shopping with MiniShop.</span>
          <a class="btn secondary small" href="/">Keep shopping</a>
        </div>`;
    }

    loadedOrders = await API.get('/api/orders');
    if (subtitle) {
      subtitle.textContent = loadedOrders.length === 0
        ? 'Your order history will appear here.'
        : `${loadedOrders.length} ${loadedOrders.length === 1 ? 'order' : 'orders'} placed`;
    }

    content.innerHTML = loadedOrders.length
      ? loadedOrders.map(orderCard).join('')
      : `<div class="empty">
           <div class="empty-icon">${Icons.box}</div>
           <h2>No orders yet</h2>
           <p>When you place an order, you'll be able to track its details and reorder items here.</p>
           <a class="btn dark" href="/">Start shopping</a>
         </div>`;
  })().catch((e) => { content.innerHTML = `<div class="msg err">${esc(e.message)}</div>`; });
})();
