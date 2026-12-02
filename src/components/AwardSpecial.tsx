import { Gift } from 'lucide-react';
import { useState } from 'react';
import { SPECIAL_ICONS, useSpecials } from '../lib/specials';
import { errorMessage, supabase } from '../lib/supabase';
import { AchievementBadge } from './AchievementBadge';
import { useToast } from './Toast';

const HUES = [0, 30, 50, 90, 140, 180, 210, 260, 300, 330];

/** Admin: Sonderabzeichen anlegen oder ein vorhandenes live an jemanden verleihen (0 Punkte) */
export function AwardSpecial({ people }: { people: { id: string; name: string }[] }) {
  const specials = useSpecials();
  const toast = useToast();
  const [to, setTo] = useState('');
  const [existing, setExisting] = useState('');
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [icon, setIcon] = useState('Star');
  const [hue, setHue] = useState(300);
  const [busy, setBusy] = useState(false);
  const Icon = SPECIAL_ICONS[icon] ?? SPECIAL_ICONS.Star;
  const creating = existing === '';

  const award = async () => {
    if (!to) return toast('Bitte jemanden auswählen', 'error');
    if (creating && !name.trim()) return toast('Bitte einen Namen angeben', 'error');
    setBusy(true);
    const { error } = await supabase.rpc('award_special', {
      p_user: to,
      p_key: creating ? null : existing,
      p_name: creating ? name : null,
      p_description: creating ? desc : null,
      p_icon: creating ? icon : null,
      p_hue: creating ? hue : null,
    });
    setBusy(false);
    if (error) return toast(await errorMessage(error), 'error');
    toast(`Verliehen an ${people.find((p) => p.id === to)?.name ?? 'Unbekannt'} – poppt gerade bei ihr/ihm auf`, 'success');
    if (creating) {
      setName('');
      setDesc('');
    }
  };

  return (
    <div className="grid gap-6 pt-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-white/60">Für wen?</span>
          <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">– auswählen –</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-white/60">Abzeichen</span>
          <select className="input" value={existing} onChange={(e) => setExisting(e.target.value)}>
            <option value="">Neues Abzeichen anlegen …</option>
            {[...specials.values()].map((s) => (
              <option key={s.key} value={s.key}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        {creating && (
          <>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-white/60">Name</span>
              <input className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Kopf hoch!" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-white/60">Beschreibung</span>
              <textarea className="input min-h-20" maxLength={200} value={desc} onChange={(e) => setDesc(e.target.value)} />
            </label>
            <div className="text-sm">
              <span className="text-white/60">Symbol</span>
              <div className="mt-1 flex flex-wrap gap-1">
                {Object.entries(SPECIAL_ICONS).map(([k, I]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setIcon(k)}
                    className={`grid size-9 place-items-center rounded-lg ${icon === k ? 'bg-gold-400/25 ring-1 ring-gold-400' : 'bg-white/5 hover:bg-white/10'}`}
                    aria-label={k}
                  >
                    <I className="size-4" />
                  </button>
                ))}
              </div>
            </div>
            <div className="text-sm">
              <span className="text-white/60">Farbe</span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {HUES.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHue(h)}
                    className={`size-7 rounded-full ${hue === h ? 'ring-2 ring-white' : ''}`}
                    style={{ background: `hsl(${h} 70% 48%)` }}
                    aria-label={`Farbton ${h}`}
                  />
                ))}
              </div>
            </div>
          </>
        )}
        <button className="btn-primary self-start" onClick={() => void award()} disabled={busy}>
          <Gift className="size-4" /> Verleihen
        </button>
      </div>
      {/* Vorschau */}
      <div className="flex flex-col items-center gap-2 rounded-2xl bg-white/[0.03] p-5 text-center ring-1 ring-white/[0.06]">
        {creating ? (
          <div
            className="grid size-24 place-items-center rounded-full shadow-xl"
            style={{ background: `radial-gradient(circle at 35% 30%, hsl(${hue} 70% 55%), hsl(${(hue + 30) % 360} 75% 24%))` }}
          >
            <Icon className="size-11 text-white drop-shadow" />
          </div>
        ) : (
          <AchievementBadge achievementKey={existing} size={96} />
        )}
        <p className="display mt-1 text-2xl">{creating ? name || 'Name' : specials.get(existing)?.name}</p>
        <p className="text-xs text-white/60">{creating ? desc || 'Beschreibung' : specials.get(existing)?.description}</p>
        <p className="tag mt-2 text-[9px] text-white/40">Sonderabzeichen · 0 Punkte</p>
      </div>
    </div>
  );
}
