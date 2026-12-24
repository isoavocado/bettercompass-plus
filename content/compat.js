// Firefox exposes the extension API on `browser`; Chrome exposes it on `chrome`.
// Point `browser` at whichever one exists so the rest of the code is shared.
// This file loads first: keep strict mode explicit so the probe harness, which
// joins all content scripts into one file, keeps the same mode as bc-core.js.
'use strict';
if (typeof globalThis.browser === 'undefined' && globalThis.chrome) globalThis.browser = globalThis.chrome;
