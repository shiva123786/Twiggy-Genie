// Page layout (hero, header, side cards) and the country-aware phone field.
(() => {
  const q = (s) => document.querySelector(s);
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
  const editProfile = () => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Edit profile'))?.click();
  const ask = (text) => { q('#chatcol').scrollIntoView({ behavior: 'smooth' }); if (text) send(text); else q('#inp').focus(); };
  const mealNow = () => { const h = new Date().getHours(); return h < 11 ? 'idli or dosa for breakfast' : h < 16 ? 'thali or biryani for lunch' : h < 19 ? 'chaat snack' : 'paneer or biryani for dinner'; };

  const hero = el(`<section id="hero"><h1>What sounds<br><i>good today?</i></h1><p>Tell Genie what you’re craving, what you’d like to spend, and what to leave out.</p>
    <button type="button" data-a="ask">Ask Genie ↘</button> <button type="button" data-a="time">Suggest for this time</button></section>`);
  hero.onclick = (e) => { const a = e.target.dataset.a; if (a) ask(a === 'time' ? mealNow() : ''); };
  q('#app').prepend(hero);

  const nav = el('<span class="nav"><button type="button" class="ghost" data-a="city">📍 Delivering in …</button> <button type="button" class="ghost" data-a="orders">Orders</button> <button type="button" class="ghost" data-a="profile">Profile</button></span>');
  nav.onclick = (e) => { const a = e.target.dataset.a; if (a === 'orders') q('#all-orders')?.scrollIntoView({ behavior: 'smooth' }); else if (a) editProfile(); };
  q('header .sp').before(nav);

  const group = el('<div class="card"><h3>Group order</h3><p class="muted">Add one dish, then share your cart with friends. Only you can check out.</p><button type="button" class="ghost">Share cart</button></div>');
  group.querySelector('button').onclick = () => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Share table'))?.click();
  q('#cart').closest('.card').after(group);

  const COUNTRIES = [['91', 'IN', '98765 43210'], ['1', 'US', '201 555 0123'], ['44', 'UK', '7400 123456'], ['971', 'AE', '50 123 4567'], ['65', 'SG', '8123 4567'], ['61', 'AU', '412 345 678']];
  function phoneField() {
    const box = el(`<div><label>Phone number (optional)</label><div class="phone"><select>${COUNTRIES.map((c) => `<option value="${c[0]}">${c[1]} +${c[0]}</option>`).join('')}</select><input type="tel" inputmode="numeric"><input type="hidden" name="phone"></div></div>`);
    const [code, num, out] = box.querySelectorAll('select,input');
    const sync = () => { num.placeholder = COUNTRIES.find((c) => c[0] === code.value)[2]; const d = num.value.replace(/\D/g, ''); out.value = d ? `+${code.value}${d}` : ''; };
    code.onchange = num.oninput = sync;
    box.set = (v = '') => { const c = COUNTRIES.find((x) => v.startsWith(`+${x[0]}`)); code.value = c ? c[0] : '91'; num.value = c ? v.slice(c[0].length + 1) : ''; sync(); };
    box.set();
    return box;
  }
  q('#signup-only').append(phoneField());
  const dialog = q('dialog'), edit = phoneField();
  dialog?.querySelector('.err').before(edit);
  if (dialog) new MutationObserver(async () => { if (dialog.open) edit.set((await api('/api/me')).user.phone); }).observe(dialog, { attributes: true, attributeFilter: ['open'] });

  const original = window.renderProfile;
  window.renderProfile = (u, usuals) => {
    original(u, usuals);
    nav.firstElementChild.textContent = `📍 Delivering in ${u.city}`;
    if (u.phone) q('#profile').insertAdjacentHTML('beforeend', `<br>📞 ${esc(u.phone)} · <a href="tel:${esc(u.phone)}">Call</a>`);
  };
  const app = q('#app');
  const loggedIn = () => document.body.classList.toggle('in', app.style.display === 'grid');
  new MutationObserver(loggedIn).observe(app, { attributes: true, attributeFilter: ['style'] });
  loggedIn();
})();
