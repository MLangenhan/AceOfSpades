import { useEffect, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { StatsDialog } from '../components/StatsDialog';

// Profil als Popup: von überall öffnen, ohne die aktuelle Seite (und ihr Spiel) zu verlassen
let open = false;
const listeners = new Set<() => void>();
const set = (v: boolean) => {
  open = v;
  listeners.forEach((l) => l());
};
export const openProfile = () => set(true);

/** Einmal in der App eingehängt; schließt sich bei jedem Seitenwechsel */
export function ProfileDialogHost() {
  const isOpen = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
  );
  const { pathname } = useLocation();
  useEffect(() => set(false), [pathname]);
  return <StatsDialog open={isOpen} onClose={() => set(false)} view="profile" />;
}
