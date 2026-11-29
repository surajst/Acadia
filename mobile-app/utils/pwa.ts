import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Progressive Web App plumbing for the web build (app.concept-edu.com).
 *
 * Two jobs: register the service worker, and keep hold of the browser's
 * install prompt so a button can show it later. Chrome fires
 * `beforeinstallprompt` once, early, and only to listeners already attached,
 * so startPwa() runs at module load in app/_layout.tsx, not in an effect.
 *
 * Native builds import this too and get no-ops.
 */

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferredPrompt: InstallPromptEvent | null = null;
let installed = false;
let started = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function startPwa() {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || started) return;
  started = true;

  window.addEventListener('beforeinstallprompt', (e) => {
    // Keep the mini-infobar away; the app offers its own Install button.
    e.preventDefault();
    deferredPrompt = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installed = true;
    emit();
  });

  // Not in development: a service worker caching Metro's dev bundles makes
  // every reload serve stale code.
  if (!__DEV__ && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.log('Service worker registration failed:', err);
    });
  }
}

export function isStandalone(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS 13+ reports itself as a Mac; the touch points give it away.
  return /iphone|ipad|ipod/i.test(ua)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/**
 * - `prompt`: the browser can install it; call install() from a tap.
 * - `ios`:    Safari has no prompt; the user adds it from the Share menu.
 * - `none`:   already installed, native app, or a browser that can't install.
 */
export type InstallKind = 'prompt' | 'ios' | 'none';

function currentKind(): InstallKind {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'none';
  if (installed || isStandalone()) return 'none';
  if (deferredPrompt) return 'prompt';
  if (isIos()) return 'ios';
  return 'none';
}

export function useInstallApp() {
  // 'none' on the first render, always: the static HTML is rendered in Node,
  // where there is no window, and the first client render must match it.
  const [kind, setKind] = useState<InstallKind>('none');

  useEffect(() => {
    const update = () => setKind(currentKind());
    update();
    listeners.add(update);
    return () => { listeners.delete(update); };
  }, []);

  const install = async () => {
    const event = deferredPrompt;
    if (!event) return;
    await event.prompt();
    const { outcome } = await event.userChoice;
    // A prompt can be shown once; after that the browser decides when to
    // offer another.
    deferredPrompt = null;
    if (outcome === 'accepted') installed = true;
    emit();
  };

  return { kind, install };
}
