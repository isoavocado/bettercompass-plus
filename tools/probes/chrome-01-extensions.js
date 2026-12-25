/* What does Firefox think of the extension?
 *
 * Runs in Firefox's own context, so it can look at the extension registry and
 * the permission store. The names starting with "chrome-" tell the harness to
 * run them there.
 */
const done = arguments[arguments.length - 1];

(async () => {
  const out = { steps: [] };
  const note = (name, value) => out.steps.push({ name, value });
  const attempt = async (name, fn) => {
    try { note(name, await fn()); }
    catch (err) { note(name + '-error', String(err && err.message ? err.message : err).slice(0, 300)); }
  };

  try {
    await attempt('policy-list', () => {
      const ids = WebExtensionPolicy.getByID ? null : null;
      const all = [];
      for (const ext of ExtensionPolicyService ? [] : []) { /* placeholder */ }
      return { hasPolicy: typeof WebExtensionPolicy !== 'undefined' };
    });

    await attempt('policy-by-id', () => {
      const policy = WebExtensionPolicy.getByID('complus@isoavocado.github.io');
      if (!policy) return null;
      return {
        id: policy.id,
        allowedOrigins: policy.allowedOrigins ? [...policy.allowedOrigins] : null,
        allowedExtensions: policy.allowedExtensions ? [...policy.allowedExtensions] : null,
        active: policy.active,
      };
    });

    await attempt('permissions-module', async () => {
      const { ExtensionPermissions } = ChromeUtils.importESModule(
        'resource://gre/modules/ExtensionPermissions.sys.mjs');
      return Object.keys(ExtensionPermissions);
    });

    await attempt('permissions-add', async () => {
      const { ExtensionPermissions } = ChromeUtils.importESModule(
        'resource://gre/modules/ExtensionPermissions.sys.mjs');
      await ExtensionPermissions.add('complus@isoavocado.github.io', {
        permissions: [],
        origins: ['http://127.0.0.1/*'],
      });
      return 'added';
    });

    await attempt('permissions-get', async () => {
      const { ExtensionPermissions } = ChromeUtils.importESModule(
        'resource://gre/modules/ExtensionPermissions.sys.mjs');
      const held = await ExtensionPermissions.get('complus@isoavocado.github.io');
      return held ? { origins: [...held.origins], permissions: [...held.permissions] } : null;
    });

    out.ok = true;
  } catch (err) {
    out.ok = false;
    out.error = String(err && err.stack ? err.stack : err).slice(0, 900);
  }
  done(out);
})();

