// Shopping cart page: live product sync, free-shipping progress bar, qty controls, summary.
(function () {
  const content = document.getElementById('content');

  async function render() {
    const cart = Cart.get();
    if (cart.length === 0) {
      content.innerHTML = `
        <div class="empty">
          <div class="empty-icon">${Icons.cart}</div>
          <h2>Your cart is empty</h2>
          <p>Looks like you haven't added anything yet. Explore our latest electronics, fashion, home goods, and books.</p>
          <a class="btn dark" href="/">Start shopping</a>
        </div>`;
      return;
    }

    const products = await Promise.all(
      cart.map((i) => API.get('/api/products/' + i.id).catch((err) => (err.status === 404 ? null : Promise.reject(err))))
    );

    const lines = [];
    let clampedNotice = false;
    cart.forEach((i, idx) => {
      const p = products[idx];
      if (!p) { Cart.remove(i.id); return; }
      const nextQty = p.stock > 0 ? Math.min(i.qty, p.stock) : i.qty;
      if (p.stock > 0 && nextQty < i.qty) clampedNotice = true;
      lines.push({ p, qty: nextQty });
    });
    if (lines.length === 0) return render();

    const subtotal = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
    const itemCount = lines.reduce((s, l) => s + l.qty, 0);
    const fee = subtotal >= FREE_SHIPPING_OVER ? 0 : SHIPPING_FEE;
    const remaining = Math.max(0, FREE_SHIPPING_OVER - subtotal);
    const hasOutOfStock = lines.some((l) => l.p.stock === 0);

    content.innerHTML = `
      ${clampedNotice ? '<div class="msg warn">Some item quantities were adjusted to match current stock availability.</div>' : ''}
      <div class="two-col">
        <div class="panel">
          <div class="cart-head-row">
            <strong>${itemCount === 1 ? '1 item' : `${itemCount} items`}</strong>
            <button class="btn danger-link" id="clear-cart" type="button">Clear cart</button>
          </div>
          ${lines.map(({ p, qty }) => `
            <div class="line">
              <a class="line-thumb" href="/product.html?id=${p.id}">
                <img src="${esc(productImgSrc(p))}" alt="${esc(p.name)}" width="88" height="66">
              </a>
              <div>
                <a class="line-title" href="/product.html?id=${p.id}">${esc(p.name)}</a>
                <div class="muted small-text tabular">${money(p.price)} each &middot; ${esc(p.category)}</div>
                ${p.stock === 0 ? '<div class="mt-2"><span class="pill pill-err">Out of stock &mdash; remove to continue</span></div>' : ''}
                ${p.stock > 0 && p.stock <= 10 ? `<div class="mt-2"><span class="pill pill-warn">Only ${p.stock} in stock</span></div>` : ''}
                <button class="btn danger-link mt-2" data-remove="${p.id}" type="button">Remove</button>
              </div>
              <div class="qty line-qty">
                <button data-dec="${p.id}" type="button" aria-label="Decrease quantity">&minus;</button>
                <span>${qty}</span>
                <button data-inc="${p.id}" type="button" aria-label="Increase quantity" ${qty >= p.stock ? 'disabled' : ''}>+</button>
              </div>
              <div class="line-total price">${money(p.price * qty)}</div>
            </div>`).join('')}
        </div>

        <aside class="panel panel-sticky">
          <h2>Order summary</h2>
          <div class="shipping-progress${remaining === 0 ? ' unlocked' : ''}">
            ${remaining === 0
              ? '<strong>Free shipping unlocked!</strong> Your order qualifies for free standard delivery.'
              : `Add <strong>${money(remaining)}</strong> more to unlock free shipping.`}
            <div class="progress-track">
              <div class="progress-fill ${progressWidthClass(subtotal)}"></div>
            </div>
          </div>
          <div class="summary-row"><span>Subtotal (${itemCount} ${itemCount === 1 ? 'item' : 'items'})</span><span class="tabular">${money(subtotal)}</span></div>
          <div class="summary-row"><span>Shipping</span><span class="tabular">${fee === 0 ? 'Free' : money(fee)}</span></div>
          <div class="summary-row total"><span>Total</span><span class="tabular">${money(subtotal + fee)}</span></div>
          ${hasOutOfStock
            ? '<button class="btn block mt-4" type="button" disabled>Remove sold-out items to continue</button>'
            : `<a class="btn block mt-4" href="/checkout.html">Proceed to checkout ${Icons.arrowRight}</a>`}
          <a class="btn secondary block mt-2" href="/">Continue shopping</a>
          <div class="summary-note">${Icons.shield}<span>Prices and stock are re-verified on our server before order placement.</span></div>
        </aside>
      </div>`;

    Cart.save(lines.map((l) => ({ id: l.p.id, qty: l.qty })));
  }

  content.addEventListener('click', async (e) => {
    const clear = e.target.closest('#clear-cart');
    if (clear) {
      Cart.clear();
      toast('Cart cleared');
      await render();
      return;
    }
    const t = e.target.closest('button');
    if (!t) return;
    const id = Number(t.dataset.inc || t.dataset.dec || t.dataset.remove);
    if (!id) return;
    const item = Cart.get().find((i) => i.id === id);
    if (t.dataset.inc && item) Cart.setQty(id, item.qty + 1);
    else if (t.dataset.dec && item) Cart.setQty(id, item.qty - 1);
    else if (t.dataset.remove) { Cart.remove(id); toast('Removed from cart'); }
    else return;
    await render();
  });

  (async () => { await initPage(); await render(); })()
    .catch((e) => { content.innerHTML = `<div class="msg err">${esc(e.message)}</div>`; });
})();
