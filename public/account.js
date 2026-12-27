// Edit-profile dialog and the Google sign-in button.
(() => {
  const q = (s) => document.querySelector(s);
  const ALL = ['peanut', 'tree_nut', 'dairy', 'gluten', 'egg', 'soy', 'shellfish', 'fish', 'sesame', 'mustard'];
  const options = (list, names = list) => list.map((v, i) => `<option value="${v}">${names[i]}</option>`).join('');
  const dlg = document.createElement('dialog');
  dlg.style.cssText = 'width:min(420px,92vw);border-radius:14px;padding:20px;background:#1f1812;color:#f5ead9;border:1px solid #3a2c20';
  dlg.innerHTML = `<form method="dialog"><h3>Edit profile</h3>
    <label>Name</label><input name="name">
    <label>Phone (include country code, e.g. +1 or +91)</label><input name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="+1 415 555 2671">
    <label>Diet</label><select name="diet">${options(['veg', 'jain', 'eggetarian', 'nonveg'], ['Vegetarian', 'Jain', 'Eggetarian', 'Non-veg'])}</select>
    <label>City</label><select name="city">${options(['Bengaluru', 'Hyderabad', 'Mumbai', 'Delhi', 'Chennai', 'Pune'])}</select>
    <label>Allergies</label><div>${ALL.map((a) => `<label style="display:inline-block;margin-right:10px"><input type="checkbox" name="allergens" value="${a}" style="width:auto"> ${a.replace('_', ' ')}</label>`).join('')}</div>
    <label>Default budget (₹)</label><input name="budget" type="number" min="50" max="100000" required>
    <label>Address</label><input name="address">
    <div class="err"></div>
    <div style="display:flex;gap:8px;margin-top:14px"><button value="save">Save</button><button type="button" class="ghost" data-close>Cancel</button></div></form>`;
  document.body.appendChild(dlg);
  const form = dlg.querySelector('form');
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  const open = async () => {
    const { user } = await api('/api/me');
    for (const k of ['name', 'phone', 'diet', 'city', 'budget', 'address']) form.elements[k].value = user[k] ?? '';
    form.querySelectorAll('[name=allergens]').forEach((c) => { c.checked = user.allergens.includes(c.value); });
    form.querySelector('.err').textContent = '';
    dlg.showModal();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    try {
      const { user } = await api('/api/me', { method: 'PUT', body: JSON.stringify({ ...Object.fromEntries(f), allergens: f.getAll('allergens'), budget: Number(f.get('budget')) }) });
      renderProfile(user);
      dlg.close();
      sys('Profile updated. Any earlier order preview is cancelled, so ask for a new one.');
    } catch (err) { form.querySelector('.err').textContent = err.message; }
  };
  const edit = document.createElement('button');
  edit.type = 'button'; edit.className = 'ghost'; edit.textContent = '✏️ Edit profile'; edit.style.marginTop = '8px'; edit.onclick = open;
  q('#profile').after(edit);

  const box = document.createElement('div');
  box.style.marginTop = '14px';
  q('#authform').after(box);
  fetch('/api/auth/google/config').then((r) => r.json()).then(({ clientId }) => {
    if (!clientId) { box.textContent = 'Google sign-in: add GOOGLE_CLIENT_ID to .env to enable it.'; return; }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = () => {
      google.accounts.id.initialize({ client_id: clientId, callback: async ({ credential }) => {
        try {
          const r = await api('/api/auth/google', { method: 'POST', body: JSON.stringify({ credential }) });
          token = r.token; localStorage.setItem('tw_token', token);
          await boot();
          if (r.isNew) open(); // new accounts must set diet, allergies and city
        } catch (err) { q('#autherr').textContent = err.message; }
      } });
      google.accounts.id.renderButton(box, { theme: 'filled_black', size: 'large', text: 'continue_with', width: 320 });
    };
    document.head.appendChild(s);
  });
})();
