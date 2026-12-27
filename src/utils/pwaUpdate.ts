import { registerSW } from 'virtual:pwa-register';

declare const __APP_BUILD_TIME__: string | undefined;

export interface PendingUpdateInfo {
  updateKey: string;
  remoteBuildTime: string;
}

type UpdateListener = (info: PendingUpdateInfo | null) => void;

const NOTIFIED_UPDATE_STORAGE_KEY = 'hubspace_notified_update_build_v1';
const MIN_AUTO_CHECK_INTERVAL_MS = 60 * 1000;

let swRegistration: ServiceWorkerRegistration | null = null;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let lastUpdateCheckMs = 0;
let reloadTriggered = false;
let initialized = false;
let pendingUpdate: PendingUpdateInfo | null = null;
const listeners = new Set<UpdateListener>();

export function getAppBuildTime(): string {
  try {
    return typeof __APP_BUILD_TIME__ === 'string' ? __APP_BUILD_TIME__ : '';
  } catch {
    return '';
  }
}

function readNotifiedKey(): string {
  try {
    return window.localStorage.getItem(NOTIFIED_UPDATE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function writeNotifiedKey(key: string): void {
  try {
    window.localStorage.setItem(NOTIFIED_UPDATE_STORAGE_KEY, key);
  } catch {
    // Ignore storage errors
  }
}

function emitUpdate(info: PendingUpdateInfo | null): void {
  pendingUpdate = info;
  for (const listener of listeners) {
    listener(info);
  }
}

function notifyOnceForUpdate(updateKey: string, remoteBuildTime: string, forceShow = false): boolean {
  if (!updateKey) return false;
  const alreadyNotified = readNotifiedKey() === updateKey;
  if (alreadyNotified && !forceShow) {
    return false;
  }
  writeNotifiedKey(updateKey);
  emitUpdate({ updateKey, remoteBuildTime });
  return true;
}

export function dismissUpdateNotification(): void {
  if (pendingUpdate?.updateKey) {
    writeNotifiedKey(pendingUpdate.updateKey);
  }
  emitUpdate(null);
}

export function onUpdateAvailable(listener: UpdateListener): () => void {
  listeners.add(listener);
  if (pendingUpdate) {
    listener(pendingUpdate);
  }
  return () => {
    listeners.delete(listener);
  };
}

async function fetchRemoteBuildTime(): Promise<string> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) return '';
    const json = (await res.json()) as { buildTime?: unknown };
    return typeof json.buildTime === 'string' ? json.buildTime.trim() : '';
  } catch {
    return '';
  }
}

async function checkRemoteVersion(forceShow = false): Promise<boolean> {
  if (typeof window === 'undefined' || !navigator.onLine) return false;
  const localBuild = getAppBuildTime();
  const remoteBuild = await fetchRemoteBuildTime();
  if (!remoteBuild || !localBuild || remoteBuild === localBuild) {
    return false;
  }
  notifyOnceForUpdate(remoteBuild, remoteBuild, forceShow);
  return true;
}

export function initPwaAutoUpdate(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloadTriggered) return;
      reloadTriggered = true;
      window.location.reload();
    });
  }

  const runSilentUpdateCheck = () => {
    if (!navigator.onLine) return;
    const now = Date.now();
    if (now - lastUpdateCheckMs < MIN_AUTO_CHECK_INTERVAL_MS) return;
    lastUpdateCheckMs = now;
    if (swRegistration) {
      void swRegistration.update().catch(() => {
        // Ignore transient network errors
      });
    }
    void checkRemoteVersion(false);
  };

  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      void (async () => {
        const remoteBuild = await fetchRemoteBuildTime();
        const fallbackKey =
          remoteBuild ||
          swRegistration?.waiting?.scriptURL ||
          `sw-waiting-${getAppBuildTime() || 'next'}`;
        notifyOnceForUpdate(fallbackKey, remoteBuild, false);
      })();
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      swRegistration = registration;
      void registration.update().catch(() => {
        // Ignore transient network errors
      });
    },
  });

  // Check on initial launch (delayed slightly so first paint stays snappy)
  setTimeout(() => {
    void checkRemoteVersion(false);
  }, 1500);

  // Check whenever returning to the app on iPad / iPhone / desktop
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      runSilentUpdateCheck();
    }
  });
  window.addEventListener('pageshow', runSilentUpdateCheck);
  window.addEventListener('online', runSilentUpdateCheck);
}

/**
 * Applies the pending update cleanly while preserving all localStorage tasks & settings.
 */
export async function applyAppUpdate(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (pendingUpdate?.updateKey) {
    writeNotifiedKey(pendingUpdate.updateKey);
  }
  emitUpdate(null);

  try {
    const reg =
      swRegistration ??
      ('serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined);

    if (reg?.waiting && updateSWFn) {
      // Trigger SKIP_WAITING on the waiting SW; fall back to cache refresh if controller doesn't swap quickly
      const fallbackTimer = setTimeout(() => {
        if (!reloadTriggered) {
          void forceRefreshAppCache();
        }
      }, 1800);
      await updateSWFn(true);
      clearTimeout(fallbackTimer);
      return;
    }
  } catch {
    // Fall through to cache refresh
  }

  await forceRefreshAppCache();
}

export async function checkForAppUpdate(): Promise<{ updated: boolean; message: string }> {
  if (typeof window === 'undefined') {
    return { updated: false, message: 'Unavailable in this environment.' };
  }
  if (!navigator.onLine) {
    return { updated: false, message: 'You are offline — connect to check for app updates.' };
  }

  lastUpdateCheckMs = Date.now();
  let foundNewerVersion = await checkRemoteVersion(true);

  if ('serviceWorker' in navigator) {
    try {
      const reg = swRegistration ?? (await navigator.serviceWorker.getRegistration());
      if (reg) {
        swRegistration = reg;
        await reg.update();
        if (reg.waiting || reg.installing) {
          const remoteBuild = await fetchRemoteBuildTime();
          const key = remoteBuild || reg.waiting?.scriptURL || `sw-waiting-${getAppBuildTime() || 'next'}`;
          notifyOnceForUpdate(key, remoteBuild, true);
          foundNewerVersion = true;
        }
      }
    } catch {
      // Ignore SW check error if version.json succeeded
    }
  }

  if (foundNewerVersion) {
    return {
      updated: true,
      message: 'A new update is available — tap Update Now in the pop-up to refresh.',
    };
  }

  return { updated: false, message: 'You are already on the latest version.' };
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
