// Product detail page: artwork, stock pill, quantity stepper, buy now, related products.
(function () {
  const content = document.getElementById('content');

  function render(p, related) {
    document.title = `${p.name} – MiniShop`;
    const out = p.stock === 0;
    const freeShip = p.price >= FREE_SHIPPING_OVER;

    const relatedHtml = related.length
      ? `<section class="related-section">
           <div class="catalog-header">
             <h2>More in ${esc(p.category)}</h2>
             <a class="nav-link" href="/?category=${encodeURIComponent(p.category)}">View all</a>
           </div>
           <div class="grid" id="related-grid">${related.map(productCardHtml).join('')}</div>
         </section>`
      : '';

    content.innerHTML = `
      <nav class="crumbs" aria-label="Breadcrumb">
        <a href="/">Shop</a>
        <span class="sep">/</span>
        <a href="/?category=${encodeURIComponent(p.category)}">${esc(p.category)}</a>
        <span class="sep">/</span>
        <span aria-current="page">${esc(p.name)}</span>
      </nav>
      <div class="detail">
        <div class="detail-media">
          <img src="${esc(productImgSrc(p))}" alt="${esc(p.name)}" width="400" height="300">
        </div>
        <div class="detail-info">
          <div class="inline-row">
            <span class="pill pill-neutral">${esc(p.category)}</span>
            ${stockBadge(p.stock)}
          </div>
          <h1>${esc(p.name)}</h1>
          <div class="detail-price-row">
            <span class="detail-price">${money(p.price)}</span>
            ${freeShip ? '<span class="pill pill-brand">Eligible for free shipping</span>' : `<span class="small-text muted">Free shipping over ${money(FREE_SHIPPING_OVER)}</span>`}
          </div>
          <p class="detail-desc">${esc(p.description)}</p>
          ${out
            ? '<div class="msg warn mb-0">This item is currently sold out. Check back soon or explore similar items below.</div>'
            : `<div class="detail-buy">
                 <div class="qty" aria-label="Quantity selector">
                   <button id="minus" type="button" aria-label="Decrease quantity">&minus;</button>
                   <span id="qty">1</span>
                   <button id="plus" type="button" aria-label="Increase quantity">+</button>
                 </div>
                 <button class="btn dark" id="add" type="button">${Icons.cart}<span>Add to cart</span></button>
                 <button class="btn" id="buy-now" type="button">Buy now</button>
               </div>
               <div id="added-actions" hidden>
                 <a class="btn secondary small" href="/cart.html">View cart &amp; checkout ${Icons.arrowRight}</a>
               </div>`}
          <div class="detail-perks">
            <div class="perk">${Icons.truck}<div><strong>Fast delivery</strong><span>Free over ${money(FREE_SHIPPING_OVER)}, else ${money(SHIPPING_FEE)}</span></div></div>
            <div class="perk">${Icons.clock}<div><strong>Quick dispatch</strong><span>Ships within 24 hours</span></div></div>
            <div class="perk">${Icons.rotate}<div><strong>Easy returns</strong><span>7-day hassle-free window</span></div></div>
            <div class="perk">${Icons.shield}<div><strong>Pay on delivery</strong><span>Verified server-side pricing</span></div></div>
          </div>
        </div>
      </div>
      ${relatedHtml}`;

    const relGrid = document.getElementById('related-grid');
    if (relGrid) {
      relGrid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-add]');
        if (!btn) return;
        const stock = Number(btn.dataset.stock);
        if (Cart.add(Number(btn.dataset.add), 1, stock)) toast(`Added ${btn.dataset.name || 'item'} to cart`);
        else toast(`Only ${Math.min(99, stock)} available in stock`);
      });
    }

    if (out) return;

    let qty = 1;
    const maxQty = Math.min(p.stock, 99);
    const qtyEl = document.getElementById('qty');
    const minus = document.getElementById('minus');
    const plus = document.getElementById('plus');

    function updateQty() {
      qtyEl.textContent = qty;
      minus.disabled = qty <= 1;
      plus.disabled = qty >= maxQty;
    }
    updateQty();

    minus.addEventListener('click', () => { qty = Math.max(1, qty - 1); updateQty(); });
    plus.addEventListener('click', () => { qty = Math.min(maxQty, qty + 1); updateQty(); });

    document.getElementById('add').addEventListener('click', () => {
      if (Cart.add(p.id, qty, p.stock)) toast(`Added ${qty} × ${p.name} to cart`);
      else toast(`Maximum available stock (${maxQty}) already in cart`);
      document.getElementById('added-actions').hidden = false;
    });

    document.getElementById('buy-now').addEventListener('click', () => {
      Cart.add(p.id, qty, p.stock);
      location.href = '/checkout.html';
    });
  }

  (async () => {
    await initPage();
    const id = Number(new URLSearchParams(location.search).get('id'));
    if (!Number.isInteger(id) || id <= 0) throw new Error('Product not found');
    const product = await API.get('/api/products/' + id);
    const sameCat = await API.get('/api/products?category=' + encodeURIComponent(product.category)).catch(() => []);
    const related = sameCat.filter((item) => item.id !== product.id).slice(0, 4);
    render(product, related);
  })().catch((e) => {
    content.innerHTML = `
      <div class="empty">
        <div class="empty-icon">${Icons.box}</div>
        <h2>${esc(e.message)}</h2>
        <p>The product you're looking for may have been removed or the link may be incorrect.</p>
        <a class="btn dark" href="/">Back to shop</a>
      </div>`;
  });
})();
