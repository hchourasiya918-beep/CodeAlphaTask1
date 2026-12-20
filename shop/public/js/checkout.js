// Checkout page: stepper, field-level validation, server-verified order placement.
(function () {
  const content = document.getElementById('content');

  function setFieldError(id, msg) {
    const input = document.getElementById(id);
    const err = document.getElementById('err-' + id);
    if (input) input.classList.toggle('invalid', Boolean(msg));
    if (err) {
      err.textContent = msg || '';
      err.hidden = !msg;
    }
  }

  function validateForm() {
    let ok = true;
    const name = document.getElementById('name').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const address = document.getElementById('address').value.trim();
    const city = document.getElementById('city').value.trim();
    const pincode = document.getElementById('pincode').value.trim();

    if (name.length < 2) { setFieldError('name', 'Please enter the recipient full name.'); ok = false; }
    else setFieldError('name', '');

    if (!/^[0-9+\-\s]{8,15}$/.test(phone)) { setFieldError('phone', 'Enter a valid 8–15 digit phone number.'); ok = false; }
    else setFieldError('phone', '');

    if (address.length < 5) { setFieldError('address', 'Enter your complete street address.'); ok = false; }
    else setFieldError('address', '');

    if (city.length < 2) { setFieldError('city', 'Enter your city.'); ok = false; }
    else setFieldError('city', '');

    if (!/^[0-9]{6}$/.test(pincode)) { setFieldError('pincode', 'Enter a valid 6-digit PIN code.'); ok = false; }
    else setFieldError('pincode', '');

    return ok;
  }

  (async () => {
    const user = await initPage();
    if (!user) { location.href = '/login.html?next=' + encodeURIComponent('/checkout.html'); return; }

    const cart = Cart.get();
    if (cart.length === 0) { location.href = '/cart.html'; return; }

    const products = await Promise.all(
      cart.map((i) => API.get('/api/products/' + i.id).catch((err) => (err.status === 404 ? null : Promise.reject(err))))
    );
    const lines = [];
    let changed = false;
    cart.forEach((i, idx) => {
      const p = products[idx];
      if (!p) { changed = true; return; }
      const qty = p.stock > 0 ? Math.min(i.qty, p.stock) : i.qty;
      if (qty !== i.qty) changed = true;
      lines.push({ p, qty });
    });
    if (changed) Cart.save(lines.map((l) => ({ id: l.p.id, qty: l.qty })));
    if (lines.length === 0 || lines.some((l) => l.p.stock === 0)) { location.href = '/cart.html'; return; }

    const subtotal = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
    const fee = subtotal >= FREE_SHIPPING_OVER ? 0 : SHIPPING_FEE;
    const total = subtotal + fee;

    content.innerHTML = `
      <div class="steps" aria-label="Checkout progress">
        <a class="step done" href="/cart.html"><span class="step-num">${Icons.check}</span><span>Cart</span></a>
        <span class="step-line" aria-hidden="true"></span>
        <span class="step active" aria-current="step"><span class="step-num">2</span><span>Delivery &amp; Confirm</span></span>
        <span class="step-line" aria-hidden="true"></span>
        <span class="step"><span class="step-num">3</span><span>Order Confirmed</span></span>
      </div>

      <div class="two-col">
        <form class="panel" id="form" novalidate>
          <h2>Delivery details</h2>
          <div id="error"></div>
          <div class="field">
            <label for="name">Full name</label>
            <input id="name" required autocomplete="name" value="${esc(user.name)}">
            <span class="field-err" id="err-name" hidden></span>
          </div>
          <div class="field">
            <label for="phone">Phone number</label>
            <input id="phone" required autocomplete="tel" inputmode="tel" placeholder="e.g. 9876543210">
            <span class="field-err" id="err-phone" hidden></span>
          </div>
          <div class="field">
            <label for="address">Street address</label>
            <textarea id="address" rows="3" required autocomplete="street-address" placeholder="House/flat no., building, street, landmark"></textarea>
            <span class="field-err" id="err-address" hidden></span>
          </div>
          <div class="row2">
            <div class="field">
              <label for="city">City</label>
              <input id="city" required autocomplete="address-level2" placeholder="e.g. Bengaluru">
              <span class="field-err" id="err-city" hidden></span>
            </div>
            <div class="field">
              <label for="pincode">PIN code</label>
              <input id="pincode" required inputmode="numeric" maxlength="6" autocomplete="postal-code" placeholder="6 digits">
              <span class="field-err" id="err-pincode" hidden></span>
            </div>
          </div>

          <h2 class="mt-4">Payment method</h2>
          <div class="payment-card">
            <div>
              <strong>Pay on Delivery (Demo)</strong>
              <span>No real payment is collected. Orders are placed as confirmed immediately.</span>
            </div>
            <span class="pill pill-ok">Selected</span>
          </div>

          <button class="btn block" id="place" type="submit">Place order &middot; ${money(total)}</button>
        </form>

        <aside class="panel panel-sticky">
          <h2>Order summary</h2>
          <div class="summary-items">
            ${lines.map((l) => `
              <div class="summary-mini">
                <img src="${esc(productImgSrc(l.p))}" alt="${esc(l.p.name)}" width="52" height="39">
                <div>
                  <strong>${esc(l.p.name)}</strong>
                  <span class="muted xs-text">Qty ${l.qty}</span>
                </div>
                <span class="tabular small-text">${money(l.p.price * l.qty)}</span>
              </div>`).join('')}
          </div>
          <div class="summary-row"><span>Subtotal</span><span class="tabular">${money(subtotal)}</span></div>
          <div class="summary-row"><span>Shipping</span><span class="tabular">${fee === 0 ? 'Free' : money(fee)}</span></div>
          <div class="summary-row total"><span>Total</span><span class="tabular">${money(total)}</span></div>
          <div class="summary-note">${Icons.shield}<span>Atomic checkout: stock and pricing are verified inside one SQLite transaction.</span></div>
        </aside>
      </div>`;

    const form = document.getElementById('form');
    ['name', 'phone', 'address', 'city', 'pincode'].forEach((id) => {
      document.getElementById(id).addEventListener('input', () => setFieldError(id, ''));
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('error');
      errBox.innerHTML = '';
      if (!validateForm()) return;

      const btn = document.getElementById('place');
      const prevHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>Placing order&hellip;</span>';

      try {
        const order = await API.post('/api/orders', {
          items: Cart.get(),
          shipping: {
            name: document.getElementById('name').value,
            phone: document.getElementById('phone').value,
            address: document.getElementById('address').value,
            city: document.getElementById('city').value,
            pincode: document.getElementById('pincode').value,
          },
        });
        Cart.clear();
        location.href = '/orders.html?placed=' + order.id;
      } catch (err) {
        if (err.status === 401) { location.href = '/login.html?next=' + encodeURIComponent('/checkout.html'); return; }
        errBox.innerHTML = `<div class="msg err">${esc(err.message)}</div>`;
        btn.disabled = false;
        btn.innerHTML = prevHtml;
      }
    });
  })().catch((e) => { content.innerHTML = `<div class="msg err">${esc(e.message)}</div>`; });
})();
