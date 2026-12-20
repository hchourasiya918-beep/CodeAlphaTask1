// Storefront home page: search, category pills, sort, in-stock filter, URL sync, skeletons.
(function () {
  const grid = document.getElementById('grid');
  const qEl = document.getElementById('q');
  const clearBtn = document.getElementById('q-clear');
  const chipsEl = document.getElementById('category-chips');
  const sortEl = document.getElementById('sort');
  const inStockEl = document.getElementById('in-stock');
  const countEl = document.getElementById('result-count');
  const emptyEl = document.getElementById('empty');
  const resetBtn = document.getElementById('reset-filters');

  let activeCategory = '';
  let categories = [];

  function renderSkeletons(n = 8) {
    grid.innerHTML = Array.from({ length: n }, () => `
      <div class="card skeleton-card" aria-hidden="true">
        <div class="skeleton sk-img"></div>
        <div class="body">
          <div class="skeleton sk-line short"></div>
          <div class="skeleton sk-line med"></div>
          <div class="skeleton sk-line"></div>
          <div class="actions">
            <div class="skeleton sk-line short"></div>
            <div class="skeleton sk-btn"></div>
          </div>
        </div>
      </div>`).join('');
  }

  function syncUrl() {
    const params = new URLSearchParams();
    if (qEl.value.trim()) params.set('q', qEl.value.trim());
    if (activeCategory) params.set('category', activeCategory);
    if (sortEl.value && sortEl.value !== 'featured') params.set('sort', sortEl.value);
    if (inStockEl.checked) params.set('in_stock', '1');
    const qs = params.toString();
    history.replaceState(null, '', qs ? '/?' + qs : '/');
  }

  function renderChips() {
    const all = ['', ...categories];
    chipsEl.innerHTML = all.map((c) => {
      const label = c || 'All products';
      const active = c === activeCategory ? ' active' : '';
      return `<button type="button" class="chip${active}" data-cat="${esc(c)}" aria-pressed="${c === activeCategory}">${esc(label)}</button>`;
    }).join('');
  }

  async function load() {
    clearBtn.hidden = !qEl.value.trim();
    syncUrl();

    const params = new URLSearchParams();
    if (qEl.value.trim()) params.set('q', qEl.value.trim());
    if (activeCategory) params.set('category', activeCategory);
    if (sortEl.value) params.set('sort', sortEl.value);
    if (inStockEl.checked) params.set('in_stock', '1');

    const products = await API.get('/api/products?' + params);
    grid.innerHTML = products.map(productCardHtml).join('');
    emptyEl.hidden = products.length > 0;
    grid.hidden = products.length === 0;
    countEl.textContent = products.length === 1 ? '1 product' : `${products.length} products`;
  }

  function resetFilters() {
    qEl.value = '';
    activeCategory = '';
    sortEl.value = 'featured';
    inStockEl.checked = false;
    renderChips();
    load().catch(showErr);
  }

  function showErr(e) {
    grid.hidden = false;
    emptyEl.hidden = true;
    grid.innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
  }

  grid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    const stock = Number(btn.dataset.stock);
    const name = btn.dataset.name || 'Item';
    if (Cart.add(Number(btn.dataset.add), 1, stock)) toast(`Added ${name} to cart`);
    else toast(`Only ${Math.min(99, stock)} available in stock`);
  });

  chipsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    activeCategory = btn.dataset.cat;
    renderChips();
    load().catch(showErr);
  });

  // Hero quick-category links
  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-jump-cat]');
    if (!link) return;
    e.preventDefault();
    activeCategory = link.dataset.jumpCat;
    renderChips();
    document.getElementById('catalog').scrollIntoView({ behavior: 'smooth' });
    load().catch(showErr);
  });

  let debounceTimer;
  qEl.addEventListener('input', () => {
    clearBtn.hidden = !qEl.value.trim();
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => load().catch(showErr), 220);
  });
  clearBtn.addEventListener('click', () => {
    qEl.value = '';
    qEl.focus();
    load().catch(showErr);
  });
  sortEl.addEventListener('change', () => load().catch(showErr));
  inStockEl.addEventListener('change', () => load().catch(showErr));
  resetBtn.addEventListener('click', resetFilters);

  renderSkeletons(8);

  (async () => {
    await initPage();
    categories = await API.get('/api/categories');

    const sp = new URLSearchParams(location.search);
    const wantedCat = sp.get('category');
    if (wantedCat && categories.includes(wantedCat)) activeCategory = wantedCat;
    if (sp.get('q')) qEl.value = sp.get('q');
    const wantedSort = sp.get('sort');
    if (wantedSort && ['featured', 'price_asc', 'price_desc', 'name_asc'].includes(wantedSort)) {
      sortEl.value = wantedSort;
    }
    if (sp.get('in_stock') === '1') inStockEl.checked = true;

    renderChips();
    await load();
  })().catch(showErr);
})();
