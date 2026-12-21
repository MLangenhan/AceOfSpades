import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { type ReactNode, useEffect } from 'react';

/** Bottom-Sheet über dem Tisch */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-end justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Schließen" className="absolute inset-0 bg-black/60" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="relative flex max-h-[88dvh] w-full max-w-[480px] flex-col rounded-t-3xl border-t border-kc-gold/25 bg-kc-900 shadow-[0_-20px_60px_rgba(0,0,0,.6)]"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <div className="flex shrink-0 items-center justify-between px-5 pt-4 pb-2">
              <h2 className="font-display text-[26px] leading-none font-extrabold text-kc-cream uppercase">{title}</h2>
              <button type="button" onClick={onClose} aria-label="Schließen" className="kc-icon-btn">
                <X size={18} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(env(safe-area-inset-bottom),20px)]">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
