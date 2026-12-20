// Shared auth page handler for login.html and register.html.
(function () {
  const mode = document.body.dataset.authMode;
  const next = safeNext(new URLSearchParams(location.search).get('next'));
  const altLink = document.getElementById('alt-auth-link');
  if (altLink) {
    altLink.href = (mode === 'register' ? '/login.html' : '/register.html') + '?next=' + encodeURIComponent(next);
  }

  // Show/hide password toggle
  const pwToggle = document.getElementById('pw-toggle');
  const pwInput = document.getElementById('password');
  if (pwToggle && pwInput) {
    pwToggle.addEventListener('click', () => {
      const showing = pwInput.type === 'text';
      pwInput.type = showing ? 'password' : 'text';
      pwToggle.textContent = showing ? 'Show' : 'Hide';
      pwToggle.setAttribute('aria-pressed', String(!showing));
    });
  }

  initPage().then((user) => { if (user) location.href = next; });

  document.getElementById('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('submit');
    const errBox = document.getElementById('error');
    const prevHtml = btn.innerHTML;
    errBox.innerHTML = '';

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    if (mode === 'register') {
      const name = document.getElementById('name').value.trim();
      if (name.length < 2) { errBox.innerHTML = '<div class="msg err">Please enter your full name (at least 2 characters).</div>'; return; }
      if (password.length < 8) { errBox.innerHTML = '<div class="msg err">Password must be at least 8 characters.</div>'; return; }
    }

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>Please wait&hellip;</span>';

    try {
      if (mode === 'register') {
        await API.post('/api/register', {
          name: document.getElementById('name').value,
          email,
          password,
        });
      } else {
        await API.post('/api/login', { email, password });
      }
      location.href = next;
    } catch (err) {
      errBox.innerHTML = `<div class="msg err">${esc(err.message)}</div>`;
      btn.disabled = false;
      btn.innerHTML = prevHtml;
    }
  });
})();
