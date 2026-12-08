import { useEffect } from 'react';
import { sound } from './sound';

// Klick-, Hover- und Schalter-Töne für die ganze Seite – einmal in der App einbinden.
// Karten der Hand haben eigene Sounds; mit data-nosound lässt sich ein Bereich ausnehmen.

const INTERACTIVE =
  'button, a[href], summary, select, [role=button], [role=tab], [role=radio], [role=switch], [role=menuitem], [role=option], input[type=checkbox], input[type=radio]';
const TOGGLES = 'input[type=checkbox], input[type=radio], [role=switch], [role=radio], [role=tab]';

function target(e: Event): HTMLElement | null {
  const el = (e.target as Element | null)?.closest?.(INTERACTIVE) as HTMLElement | null;
  if (!el || el.closest('[data-hand], [data-nosound]')) return null;
  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
  return el;
}

export function useUiSounds() {
  useEffect(() => {
    let pendingClick = 0;
    let lastHover: Element | null = null;
    let lastHoverAt = 0;
    let lastDialogAt = 0;

    const onClick = (e: MouseEvent) => {
      const el = target(e);
      if (!el) return;
      if (el.matches(TOGGLES)) {
        sound.toggle();
        return;
      }
      // Öffnet der Klick einen Dialog, klingt stattdessen der Schalter (siehe unten)
      clearTimeout(pendingClick);
      pendingClick = window.setTimeout(() => sound.click(), 0);
    };

    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = target(e);
      if (!el || el === lastHover) {
        if (!el) lastHover = null;
        return;
      }
      lastHover = el;
      const now = performance.now();
      if (now - lastHoverAt < 70) return;
      lastHoverAt = now;
      sound.hover();
    };

    const isDialog = (n: Node) =>
      n instanceof HTMLElement && (n.getAttribute('role') === 'dialog' || n.firstElementChild?.getAttribute('role') === 'dialog');
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.addedNodes) {
          if (!isDialog(n)) continue;
          const now = performance.now();
          if (now - lastDialogAt < 250) return;
          lastDialogAt = now;
          clearTimeout(pendingClick);
          sound.toggle();
          return;
        }
      }
    });

    document.addEventListener('click', onClick, true);
    document.addEventListener('pointerover', onOver, true);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      clearTimeout(pendingClick);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('pointerover', onOver, true);
      observer.disconnect();
    };
  }, []);
}
