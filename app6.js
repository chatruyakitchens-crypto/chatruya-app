/* Chatruya Kitchens — one-tap joining: invite links, welcome screen, owner picker, install button */
(function () {
  'use strict';
  const A = window.App;
  const { C, S, $, esc, toast, views, acts, render, ui } = A;

  // ---------- invite payload: link + passcode packed into the address after # (never sent to any server) ----------
  const b64e = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64d = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
  const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');
  function inviteLink() { return appUrl() + '#join/' + b64e(JSON.stringify({ u: S.meta.syncUrl, k: S.meta.syncKey, n: S.meta.kitchenName || 'Chatruya Kitchens' })); }
  function parseInvite(text) {
    const m = /#join\/([A-Za-z0-9_\-]+)/.exec(String(text || ''));
    if (!m) return null;
    try { const p = JSON.parse(b64d(m[1])); return p && p.u && p.k ? p : null; } catch (e) { return null; }
  }
  const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent || '');
  const owners = () => ((S.get('config', 'kitchen') || {}).owners || []).filter(Boolean);

  // ---------- connect this phone ----------
  async function join(url, key, name) {
    url = String(url || '').trim(); key = String(key || '').trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\/.+\/exec/.test(url)) throw new Error('That is not a kitchen invite. Ask an owner to send it again from ☰ → Settings → Invite a phone.');
    if (!key) throw new Error('The passcode is missing.');
    await S.setMeta('syncUrl', url); await S.setMeta('syncKey', key);
    if (name != null && String(name).trim()) await S.setMeta('userName', String(name).trim());
    await S.setMeta('lastServerTs', 0); await S.setMeta('lastSyncError', ''); await S.setMeta('lastSyncAt', 0);
    const all = C.TABLES.flatMap((t) => S.raw(t)); all.forEach((r) => { r._d = 1; }); if (all.length) await S.adapter.putRecords(all);
    try {
      const r = await S.sync(window.fetch.bind(window));
      return r;
    } catch (e) {
      if (/key does not match/i.test(e.message)) { await S.setMeta('syncKey', ''); throw new Error('Wrong passcode. Check it with an owner and try again.'); }
      throw new Error(navigator.onLine ? e.message : 'No internet. Connect to WiFi or mobile data and try again.');
    }
  }
  async function joinAndShow(url, key, name) {
    ui.joinBusy = true; ui.joinErr = ''; render();
    try {
      const r = await join(url, key, name);
      ui.joinBusy = false; ui.joinDone = true;
      toast('Connected to ' + (S.meta.kitchenName || 'the kitchen') + (r && r.pulled ? '. ' + r.pulled + ' records downloaded.' : ''));
      if (location.hash !== '#today') location.hash = '#today'; else render();
    } catch (e) { ui.joinBusy = false; ui.joinErr = e.message || String(e); render(); }
  }

  // invite link opened directly (Android, or Safari on iPhone)
  async function handleJoinHash() {
    const p = parseInvite(location.hash); if (!p) return;
    history.replaceState(null, '', location.pathname + '#today');
    if (S.meta.syncUrl === p.u && S.meta.syncKey === p.k) { toast('This phone is already connected'); render(); return; }
    if (p.n && !S.meta.kitchenName) await S.setMeta('kitchenName', p.n);
    await joinAndShow(p.u, p.k, null);
  }
  views.join = () => '<div class="empty"><p>Connecting…</p></div>';
  window.addEventListener('hashchange', () => { if (/^#join\//.test(location.hash)) handleJoinHash(); });
  (A.ready || Promise.resolve()).then(handleJoinHash);

  // ---------- install button ----------
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (!A.sheetOpen()) render(); });
  window.addEventListener('appinstalled', () => { installEvt = null; toast('App installed. Open it from your home screen.'); });
  acts.install = async () => { if (!installEvt) return; installEvt.prompt(); try { await installEvt.userChoice; } catch (e) { /* closed */ } installEvt = null; render(); };
  function installCard() {
    if (isStandalone()) return '';
    if (installEvt) return '<div class="card" style="margin-bottom:12px"><b>Put the app on your home screen</b><p class="sub" style="margin:4px 0 10px">Then open it from the icon every time, like any other app.</p><button class="btn warm" data-act="install">Install app</button></div>';
    if (isIOS()) return '<div class="note"><b>iPhone:</b> tap the Share button <b>⬆</b>, then <b>Add to Home Screen</b>. Then open the app from the new icon.</div>';
    return '';
  }

  // ---------- welcome screen for a phone that isn't connected yet ----------
  function welcome() {
    let h = '<div class="card" style="margin-bottom:14px;text-align:center;padding:22px 16px"><h1 style="font-size:24px;margin-bottom:6px">Welcome to ' + esc(S.meta.kitchenName || 'Chatruya Kitchens') + '</h1>' +
      '<p class="sub" style="margin:0">Connect this phone to the kitchen to see the same orders, stock and menu as everyone else.</p></div>';
    if (ui.joinBusy) return h + '<div class="empty"><p>Connecting and downloading the kitchen’s data…</p></div>';
    h += installCard();
    if (ui.joinErr) h += '<div class="note" style="border-left-color:#C2401F;color:#C2401F">' + esc(ui.joinErr) + '</div>';
    h += '<div class="card" style="margin-bottom:12px"><b>Got an invite on WhatsApp?</b><p class="sub" style="margin:4px 0 10px">Tap the link in the message. Or, if you opened this app from the home-screen icon, copy the whole invite message and paste it here.</p>' +
      '<textarea class="in" id="joinPaste" rows="3" placeholder="Paste the invite message here"></textarea>' +
      '<div class="btns" style="margin-top:10px"><button class="btn warm" data-act="joinPaste">Connect this phone</button></div></div>';
    h += '<p class="sub">No invite? Ask an owner whose phone is connected: <b>☰ → Settings → Invite a phone</b>. It sends you everything in one WhatsApp message.</p>';
    h += '<details class="more"><summary><span>Enter the link and passcode yourself</span></summary><div class="inner">' +
      '<label class="f"><span>Sync link</span><input class="in" id="joinUrl" type="url" placeholder="https://script.google.com/macros/s/…/exec"></label>' +
      '<label class="f"><span>Kitchen passcode</span><input class="in" id="joinKey" autocomplete="off" autocapitalize="off"></label>' +
      '<div class="btns" style="margin-bottom:14px"><button class="btn small" data-act="joinManual">Connect</button></div></div></details>';
    h += '<p class="sub" style="margin-top:14px">Just looking around? <button class="link" data-act="joinSkip">Use without connecting</button></p>';
    return h;
  }
  acts.joinPaste = () => {
    const t = ($('#joinPaste') || {}).value || ''; const p = parseInvite(t);
    if (!p) { ui.joinErr = 'That message has no invite link in it. Copy the whole WhatsApp message, including the link, and paste again.'; render(); return; }
    if (p.n && !S.meta.kitchenName) S.setMeta('kitchenName', p.n);
    joinAndShow(p.u, p.k, null);
  };
  acts.joinManual = () => joinAndShow(($('#joinUrl') || {}).value, ($('#joinKey') || {}).value, null);
  acts.joinSkip = async () => { await S.setMeta('joinSkipped', true); render(); };

  // ---------- "who is using this phone?" ----------
  function ownerPicker() {
    const list = owners(); if (!list.length || S.meta.userName || S.meta.namePicked) return '';
    return '<div class="card" style="margin-bottom:12px"><b>Who is using this phone?</b><p class="sub" style="margin:4px 0 10px">Your name is saved with the orders you take.</p><div class="chips">' +
      list.map((n) => '<button type="button" class="btn small alt" data-act="pickOwner:' + encodeURIComponent(n) + '">' + esc(n) + '</button>').join(' ') +
      ' <button type="button" class="link" data-act="pickOwner:">Skip</button></div></div>';
  }
  acts.pickOwner = async (n) => { n = decodeURIComponent(n || ''); if (n) await S.setMeta('userName', n); await S.setMeta('namePicked', true); toast(n ? 'Hi ' + n : 'Skipped'); render(); };

  const todayView = views.today;
  views.today = (arg) => {
    const fresh = !A.syncConfigured() && !S.meta.joinSkipped && !C.TABLES.some((t) => S.list(t).length);
    if (fresh || ui.joinBusy) return welcome();
    return ownerPicker() + (A.syncConfigured() ? '' : '<div class="note">This phone isn’t connected to the kitchen, so its data stays here only. <button class="link" data-act="go:settings">Connect</button></div>') + todayView(arg);
  };

  // ---------- invite from a connected phone ----------
  acts.invite = async () => {
    if (!A.syncConfigured()) { toast('Connect this phone first'); return; }
    const k = S.meta.kitchenName || 'Chatruya Kitchens';
    const text = 'Join the ' + k + ' app 👇\n' + inviteLink() + '\n\n' +
      '1. Tap the link above (Android: open in Chrome. iPhone: open in Safari).\n' +
      '2. Add it to your home screen: Chrome ⋮ → Install app, or Safari Share → Add to Home Screen.\n' +
      '3. Open the app from the icon. If it asks, copy this whole message and paste it into the app.\n\n' +
      'Kitchen passcode: ' + S.meta.syncKey + '\nPlease don’t forward this outside the kitchen.';
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
  };
  acts.copyInvite = async () => { try { await navigator.clipboard.writeText(inviteLink()); toast('Invite link copied'); } catch (e) { toast('Could not copy. Use Invite a phone instead.'); } };

  // settings: owners list (shared with every phone)
  acts.saveOwners = async () => {
    const v = (($('#ownersIn') || {}).value || '').split(/[,\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 8);
    const kc = S.get('config', 'kitchen') || {};
    await S.put('config', { ...kc, id: 'kitchen', name: kc.name || S.meta.kitchenName || 'Chatruya Kitchens', owners: v });
    toast(v.length ? 'Owners saved: ' + v.join(', ') : 'Owners cleared'); render();
  };
  A.ownersField = () => '<label class="f"><span>Owners (comma between names)</span><input class="in" id="ownersIn" value="' + esc(owners().join(', ')) + '" placeholder="e.g. Venkat, Priya, Ravi, Lakshmi"></label>' +
    '<div class="btns" style="margin:-4px 0 14px"><button class="btn small alt" data-act="saveOwners">Save owners</button></div>' +
    '<p class="sub" style="margin:-6px 0 14px">Each phone picks its owner from this list once. Shared with every phone.</p>';
  A.inviteBlock = () => A.syncConfigured()
    ? '<div class="card" style="margin-bottom:12px"><b>Connected.</b> Kitchen passcode: <b>' + esc(S.meta.syncKey) + '</b><p class="sub" style="margin:4px 0 10px">To add another phone, send an invite on WhatsApp. It has the link and passcode in one message, so nobody needs to remember them.</p>' +
      '<div class="btns"><button class="btn warm" data-act="invite">Invite a phone</button><button class="btn small alt" data-act="copyInvite">Copy invite link</button></div></div>'
    : '';
  A.join = join; A.parseInvite = parseInvite; A.inviteLink = inviteLink;
})();
