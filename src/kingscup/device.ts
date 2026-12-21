// King's Cup: Bildschirm anlassen, Vibration, App-Metadaten fürs Handy

import { useEffect } from 'react';

/** Vibration (nur Android; iOS ignoriert das still) */
export function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // egal
  }
}

type Sentinel = { release: () => Promise<void> };

/** Bildschirm bleibt an, solange die Komponente sichtbar ist */
export function useWakeLock(active = true) {
  useEffect(() => {
    if (!active) return;
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } }).wakeLock;
    if (!wl) return;
    let lock: Sentinel | null = null;
    let gone = false;
    const take = () => {
      if (document.visibilityState !== 'visible') return;
      wl.request('screen')
        .then((l) => {
          if (gone) void l.release().catch(() => undefined);
          else lock = l;
        })
        .catch(() => undefined);
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', take);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}

/** Setzt Manifest, Icons und App-Meta-Tags für „Zum Home-Bildschirm“, solange King's Cup offen ist */
export function useKcHead(title: string) {
  useEffect(() => {
    const base = import.meta.env.BASE_URL;
    const prevTitle = document.title;
    document.title = title;
    const added: Element[] = [];
    const changed: [Element, string, string | null][] = [];
    const set = (tag: 'link' | 'meta', key: 'rel' | 'name', keyVal: string, attr: 'href' | 'content', value: string) => {
      const el = document.head.querySelector(`${tag}[${key}="${keyVal}"]`);
      if (el) {
        changed.push([el, attr, el.getAttribute(attr)]);
        el.setAttribute(attr, value);
      } else {
        const n = document.createElement(tag);
        n.setAttribute(key, keyVal);
        n.setAttribute(attr, value);
        document.head.appendChild(n);
        added.push(n);
      }
    };
    set('link', 'rel', 'manifest', 'href', `${base}kingscup.webmanifest`);
    set('link', 'rel', 'apple-touch-icon', 'href', `${base}kingscup/icon-180.png`);
    set('meta', 'name', 'apple-mobile-web-app-capable', 'content', 'yes');
    set('meta', 'name', 'mobile-web-app-capable', 'content', 'yes');
    set('meta', 'name', 'apple-mobile-web-app-title', 'content', "King's Cup");
    set('meta', 'name', 'apple-mobile-web-app-status-bar-style', 'content', 'black-translucent');
    set('meta', 'name', 'theme-color', 'content', '#0a0f24');
    return () => {
      document.title = prevTitle;
      for (const el of added) el.remove();
      for (const [el, attr, v] of changed) (v === null ? el.removeAttribute(attr) : el.setAttribute(attr, v));
    };
  }, [title]);
}

export const isStandalone = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
export const isPhone = () => typeof navigator !== 'undefined' && /iphone|ipod|android.*mobile|android/i.test(navigator.userAgent);
