// "New version" banner. The service worker downloads an update in the background and waits;
// tapping the banner activates it and reloads. It is not applied on its own, so a lesson
// in progress is never reloaded under the learner.
import { registerSW } from 'virtual:pwa-register';
import { h } from './dom.js';

const CHECK_EVERY_MS = 60 * 60 * 1000;

export function watchForUpdates() {
  let banner = null;
  // The new worker activates on the "skip waiting" message and takes over the page; reload to run its files.
  const applyUpdate = () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    updateSW(true);
  };
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (banner) return;
      banner = h('div', { class: 'update-banner', role: 'status' },
        h('span', {}, 'New version ready'),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: applyUpdate }, 'Update'),
        h('button', { class: 'btn btn-ghost', type: 'button', 'aria-label': 'Dismiss', onclick: () => banner.remove() }, '✕'),
      );
      document.body.append(banner);
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // A phone app can stay open for days: look for a new version hourly and whenever it comes back to the front.
      setInterval(() => registration.update().catch(() => {}), CHECK_EVERY_MS);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) registration.update().catch(() => {}); });
    },
  });
}
