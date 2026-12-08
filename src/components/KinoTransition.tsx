import { type MouseEvent, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';

// Rückweg zur Spielauswahl: zwei schwarze Kinobalken schließen sich von oben und unten,
// dann übernimmt die Startseite, die mit geschlossenen Balken beginnt und sie wieder öffnet.

const CLOSE_MS = 650;

export function useBackToStart() {
  const navigate = useNavigate();
  const [closing, setClosing] = useState(false);

  const go = (e?: MouseEvent) => {
    e?.preventDefault();
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => navigate('/'), CLOSE_MS);
  };

  const overlay = closing
    ? createPortal(
        <div className="fixed inset-0 z-[200]" aria-hidden>
          <div className="absolute inset-x-0 top-0 bg-black" style={{ animation: `barsClose ${CLOSE_MS}ms cubic-bezier(.7,0,.2,1) both` }} />
          <div className="absolute inset-x-0 bottom-0 bg-black" style={{ animation: `barsClose ${CLOSE_MS}ms cubic-bezier(.7,0,.2,1) both` }} />
          <style>{'@keyframes barsClose { from { height: 0 } to { height: 50.5vh } }'}</style>
        </div>,
        document.body,
      )
    : null;

  return { go, overlay };
}
