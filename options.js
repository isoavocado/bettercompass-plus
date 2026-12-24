if (typeof globalThis.browser === 'undefined' && globalThis.chrome) globalThis.browser = globalThis.chrome;
// Options page: add or remove extra Compass addresses. *.compass.education needs nothing; anything else is an optional
// permission for that one site plus a content script registered for it by background.js.
const input = document.getElementById('address');
const form = document.getElementById('add');
const statusEl = document.getElementById('status');
const listEl = document.getElementById('list');
const emptyEl = document.getElementById('empty');

const say = (text, error = false) => { statusEl.textContent = text; statusEl.className = error ? 'error' : ''; };

// "compass.school.edu.au", "https://compass.school.edu.au/anything" -> "https://compass.school.edu.au" (https only)
function toOrigin(raw) {
  let s = String(raw ?? '').trim();
  if (!s) throw new Error('Type the address of your Compass website.');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`;
  const url = new URL(s);
  if (url.protocol !== 'https:') throw new Error('The address has to start with https://.');
  if (!url.hostname.includes('.') || /^\d+(\.\d+){3}$/.test(url.hostname)) throw new Error('That does not look like a website address.');
  return url.origin;
}
const isBuiltIn = origin => /^https:\/\/(?:[a-z0-9-]+\.)+compass\.education$/i.test(origin);

async function getOrigins() { return (await browser.storage.local.get('customOrigins')).customOrigins ?? []; }

async function draw() {
  const origins = await getOrigins();
  listEl.replaceChildren(...origins.map(o => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = o;
    const remove = document.createElement('button');
    remove.type = 'button'; remove.textContent = 'Remove';
    remove.onclick = async () => {
      remove.disabled = true;
      try {
        await browser.runtime.sendMessage({ type: 'unregisterOrigin', origin: o });
        await browser.storage.local.set({ customOrigins: (await getOrigins()).filter(x => x !== o) });
        await browser.permissions.remove({ origins: [`${o}/*`] });
        say(`Removed ${o}. Pages already open keep the extension until they are reloaded.`);
      } catch (err) { say(`Could not remove it: ${err.message}`, true); }
      draw();
    };
    li.append(name, remove);
    return li;
  }));
  emptyEl.hidden = origins.length > 0;
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  let origin;
  try { origin = toOrigin(input.value); } catch (err) { say(err.message, true); return; }
  if (isBuiltIn(origin)) { say('That address already works. Nothing to add.'); return; }
  if ((await getOrigins()).includes(origin)) { say('That address is already added.'); return; }
  try {
    const granted = await browser.permissions.request({ origins: [`${origin}/*`] });    // has to run straight from the click
    if (!granted) { say('Firefox did not give permission, so nothing was added.', true); return; }
    const res = await browser.runtime.sendMessage({ type: 'registerOrigin', origin });
    if (!res?.ok) throw new Error(res?.error || 'could not register the extension on that site');
    await browser.storage.local.set({ customOrigins: [...(await getOrigins()), origin] });
    input.value = '';
    say(`Added ${origin}. Reload your Compass page to use it.`);
  } catch (err) { say(`Could not add it: ${err.message}`, true); }
  draw();
});

draw();
