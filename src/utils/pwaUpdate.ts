import { registerSW } from 'virtual:pwa-register';

declare const __APP_BUILD_TIME__: string | undefined;

let swRegistration: ServiceWorkerRegistration | null = null;
let lastUpdateCheckMs = 0;
let reloadTriggered = false;
let initialized = false;

const MIN_AUTO_CHECK_INTERVAL_MS = 60 * 1000;

export function getAppBuildTime(): string {
  try {
    return typeof __APP_BUILD_TIME__ === 'string' ? __APP_BUILD_TIME__ : '';
  } catch {
    return '';
  }
}

export function initPwaAutoUpdate(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if ('serviceWorker' in navigator) {
    // Automatically reload once when a newly deployed service worker takes control
    // (critical for iPad/iPhone Home Screen PWAs that stay suspended in memory)
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloadTriggered) return;
      reloadTriggered = true;
      window.location.reload();
    });
  }

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      void updateSW(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      swRegistration = registration;

      const checkSilently = () => {
        if (!navigator.onLine) return;
        const now = Date.now();
        if (now - lastUpdateCheckMs < MIN_AUTO_CHECK_INTERVAL_MS) return;
        lastUpdateCheckMs = now;
        void registration.update().catch(() => {
          // Ignore transient network errors
        });
      };

      // Check whenever the PWA returns to foreground on iPad/iPhone/desktop
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkSilently();
        }
      });
      window.addEventListener('pageshow', checkSilently);
      window.addEventListener('online', checkSilently);
    },
  });
}

export async function checkForAppUpdate(): Promise<{ updated: boolean; message: string }> {
  if (typeof window === 'undefined') {
    return { updated: false, message: 'Unavailable in this environment.' };
  }
  if (!navigator.onLine) {
    return { updated: false, message: 'You are offline — connect to check for app updates.' };
  }
  if (!('serviceWorker' in navigator)) {
    window.location.reload();
    return { updated: true, message: 'Reloading app...' };
  }

  try {
    const reg = swRegistration ?? (await navigator.serviceWorker.getRegistration());
    if (!reg) {
      window.location.reload();
      return { updated: true, message: 'Reloading latest version...' };
    }
    swRegistration = reg;
    lastUpdateCheckMs = Date.now();
    await reg.update();

    if (reg.waiting) {
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      return { updated: true, message: 'New version found — updating now...' };
    }

    if (reg.installing) {
      return { updated: true, message: 'Downloading new version — app will reload shortly...' };
    }

    return { updated: false, message: 'You are already on the latest version.' };
  } catch {
    return {
      updated: false,
      message: 'Could not reach server to check updates. Try Force Refresh App instead.',
    };
  }
}

/**
 * Clears cached service worker files and reloads from the network without touching
 * localStorage (so all local tasks, settings, and offline edits remain intact).
 */
export async function forceRefreshAppCache(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const cacheKeys = await window.caches.keys();
      await Promise.all(cacheKeys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // Proceed with reload even if cache cleanup partially fails
  }
  const url = new URL(window.location.href);
  url.searchParams.set('v', String(Date.now()));
  window.location.replace(url.toString());
}
