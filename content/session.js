// Signed-in state.
//
// Compass does not announce an expired session: its services simply start
// answering with the sign-in page, or with a 401. This file is the one place
// that notices, so the interface can say what is wrong instead of showing a
// page of empty cards.
//
// Three signals, in order of how quickly they arrive:
//   1. the page itself is the sign-in page (Compass redirects there when a
//      session ends);
//   2. a Compass service answers with 401, 403, or the sign-in page;
//   3. Compass never gives the page a user ID, so it has no session either.

const sessionState = { signedIn: true, reason: '', listeners: [] };

function markSignedOut(reason) {
  if (!sessionState.signedIn) return;
  sessionState.signedIn = false;
  sessionState.reason = reason || 'Your Compass session has ended.';
  for (const fn of sessionState.listeners) {
    try { fn(sessionState); } catch (err) { console.warn('[Compass Timetable] session listener failed:', err); }
  }
}

// The other direction: a service answered normally, so the session works again.
// Without this the sign-out notice stayed up for the rest of the page's life.
function markSignedIn() {
  if (sessionState.signedIn) return;
  sessionState.signedIn = true;
  sessionState.reason = '';
  for (const fn of sessionState.listeners) {
    try { fn(sessionState); } catch (err) { console.warn('[Compass Timetable] session listener failed:', err); }
  }
}

function onSessionChange(fn) {
  sessionState.listeners.push(fn);
  return fn;
}

// Every Compass request goes past this check (see api.js), so one place knows
// whether the session is still good.
function checkAuth(res) {
  try {
    const url = res?.url || '';
    const status = res?.status ?? 0;
    let bad = false;
    if (status === 401) { markSignedOut('Compass answered 401: this session has ended.'); bad = true; }
    else if (status === 403) { markSignedOut('Compass answered 403: this session has ended.'); bad = true; }
    else if (/\/login(?:\.aspx)?(?:[/?#]|$)/i.test(url)) { markSignedOut('Compass redirected to its sign-in page.'); bad = true; }
    else if (/\/Services\//i.test(url)) {
      const type = (res.headers?.get?.('content-type') || '').toLowerCase();
      if (type.includes('text/html')) { markSignedOut('Compass answered with its sign-in page.'); bad = true; }
    }
    // A normal answer means the session works again (the user signed back in), but
    // demo data on the sign-in page itself is not evidence of a real session.
    const onLoginPage = /\/login(?:\.aspx)?(?:[/?#]|$)/i.test(location.pathname + location.search);
    if (!bad && !onLoginPage && status >= 200 && status < 400 && !/\/login(?:\.aspx)?(?:[/?#]|$)/i.test(url)) markSignedIn();
  } catch (err) { /* a failed check must never break the request itself */ }
  return res;
}

// The sign-in page for this school.
function sessionLoginUrl() {
  try {
    return new URL('/login.aspx', location.origin).href;
  } catch (err) {
    return `${location.origin}/login.aspx`;
  }
}

// ---- the notice ----

function sessionBannerNode({ onSwitch } = {}) {
  const banner = el('div', 'session-banner');
  banner.setAttribute('role', 'status');

  const iconWrap = el('span', 'sb-icon');
  iconWrap.append(iconNode('warning'));

  const text = el('div', 'sb-text');
  text.append(
    el('b', '', "You're signed out of Compass."),
    el('span', '', 'BetterCompass+ cannot load your timetable, tasks or news until you sign in again.')
  );

  const actions = el('div', 'sb-actions');
  const switchBtn = el('button', 'btn sb-primary', 'Show the original Compass');
  switchBtn.type = 'button';
  switchBtn.title = 'Switch back to Compass so you can sign in';
  switchBtn.onclick = () => { onSwitch?.(); };
  const signIn = el('a', 'btn sb-quiet', 'Open the sign-in page');
  signIn.href = sessionLoginUrl();
  signIn.target = '_blank';
  signIn.rel = 'noopener';
  signIn.title = sessionLoginUrl();
  const close = el('button', 'sb-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Dismiss this notice');
  close.append(iconNode('close'));
  close.onclick = () => banner.remove();
  actions.append(switchBtn, signIn, close);

  banner.append(iconWrap, text, actions);
  return banner;
}

// Puts the notice in the slot (and takes it away again when the session works).
function mountSessionBanner(slot, { onSwitch } = {}) {
  if (!slot) return;
  let dismissed = false;
  const paint = () => {
    const wanted = !sessionState.signedIn && !dismissed;
    const current = slot.querySelector('.session-banner');
    if (wanted && !current) slot.append(sessionBannerNode({ onSwitch }));
    else if (!wanted && current) current.remove();
  };
  // A dismissal lasts until the session changes again, so a sign-out later on
  // brings the notice back.
  slot.addEventListener('click', e => {
    if (e.target?.closest?.('.sb-close')) dismissed = true;
  });
  onSessionChange(paint);
  paint();
}
