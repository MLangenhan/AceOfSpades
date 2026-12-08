import {
  ACHIEVEMENT_BY_KEY,
  achievementsOf,
  type AchievementDef,
  achievementPoints,
  achievementProgress,
  GAME_KEYS,
  type GameKey,
  gameOfAchievement,
  RARITIES,
  type Rarity,
  type ResultLite,
  titlesOf,
} from '@engine';
import { BJ_COUNTER_KEYS } from '@blackjack';
import { PK_COUNTER_KEYS } from '@poker';
import { QP_COUNTER_KEYS } from '@quizpoker';
import { Check, Lock, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { openProfile } from '../lib/profileDialog';
import { AchievementBadge } from '../components/AchievementBadge';
import { Nametag } from '../components/Nametag';
import { TitleShop } from '../components/TitleShop';
import { AwardSpecial } from '../components/AwardSpecial';
import { achievementDef, useSpecials } from '../lib/specials';
import { useToast } from '../components/Toast';
import { TopBar } from '../components/TopBar';
import { VideoTile } from '../components/VideoTile';
import { useAuth } from '../lib/auth';
import { AVATAR_COLORS, AVATARS, CARD_BACKS, cardBackSvg, CONFETTI, EXTRA_REACTIONS, FELTS, type FrameKey, FRAME_STYLE, frameLook, FRAMES, type Unlockable } from '../lib/cosmetics';
import { usePrefs } from '../lib/prefs';
import { GAME_LABEL, type SeasonGame, type SeasonReward, seasonTitleKey, TIER_LABEL, UNIT, useMyRewards, useSeasons, useSeasonStandings } from '../lib/seasons';
import { SeasonCoin } from '../components/SeasonBoard';
import { errorMessage, supabase } from '../lib/supabase';

interface Earned {
  user_id: string;
  key: string;
  earned_at: string;
}

interface Look {
  badges: string[];
  title: string | null;
  showBadges: boolean;
  showTitle: boolean;
  frame: FrameKey | null;
  avatar: string | null;
  avatarColor: string | null;
  crown?: string[] | null;
}

const ORDER: Rarity[] = ['mythic', 'legendary', 'epic', 'rare', 'common'];
const RESULT_COLS = 'user_id, game_id, table_id, points, won, kind, solo, is_soloist, created_at';

const RARITY_TEXT: Record<Rarity, string> = {
  common: 'text-amber-500',
  rare: 'text-slate-200',
  epic: 'text-yellow-300',
  legendary: 'text-sky-300',
  mythic: 'text-fuchsia-300',
};
const RARITY_BG: Record<Rarity, string> = {
  common: 'from-amber-900/20',
  rare: 'from-slate-400/10',
  epic: 'from-yellow-600/15',
  legendary: 'from-sky-500/15 via-fuchsia-500/5',
  mythic: 'from-purple-700/25 via-black/10',
};

type Tab = 'erfolge' | 'vitrine' | 'shop' | 'verleihen';

/** Trophäenschrank: Vorschau des Namensschilds, Erfolge, Vitrine und Titel-Shop */
export function AchievementsContent({ game = 'doppelkopf', profilePage = false }: { game?: GameKey; profilePage?: boolean }) {
  const ACHIEVEMENTS = achievementsOf(game);
  const TITLES = titlesOf(game);
  const { session, profile } = useAuth();
  const me = session?.user.id ?? null;
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(profilePage ? 'vitrine' : 'erfolge');
  const [all, setAll] = useState<Earned[] | null>(null);
  const [names, setNames] = useState(new Map<string, string>());
  // Admins dürfen Sonderabzeichen verleihen
  const [isAdmin, setIsAdmin] = useState(false);
  const specials = useSpecials();
  const [players, setPlayers] = useState(0);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [owned, setOwned] = useState<string[]>([]);
  const [look, setLook] = useState<Look>({ badges: [], title: null, showBadges: true, showTitle: true, frame: null, avatar: null, avatarColor: null });
  const [peekTitle, setPeekTitle] = useState<string | null>(null);
  const [filter, setFilter] = useState<'alle' | 'frei' | 'fehlt'>('alle');
  const [detail, setDetail] = useState<AchievementDef | null>(null);
  const [prefs, setPref] = usePrefs();

  useEffect(() => {
    if (!me) return;
    void supabase
      .from('admins')
      .select('user_id')
      .eq('user_id', me)
      .maybeSingle()
      .then(({ data }) => setIsAdmin(!!data));
  }, [me]);

  useEffect(() => {
    if (!me) return;
    (async () => {
      const [{ data: earned }, { count }, { data: mine }, { data: fox }, { data: profs }, { data: titles }] = await Promise.all([
        supabase.from('user_achievements').select('user_id, key, earned_at'),
        game === 'blackjack'
          ? supabase.from('bj_leaderboard').select('user_id', { count: 'exact', head: true })
          : game === 'poker'
            ? supabase.from('pk_leaderboard').select('user_id', { count: 'exact', head: true }).gt('hands', 0)
            : game === 'quizpoker'
              ? supabase.from('qp_leaderboard').select('user_id', { count: 'exact', head: true }).gt('rounds', 0)
              : supabase.from('player_stats').select('user_id', { count: 'exact', head: true }).gt('games', 0),
        supabase.from('game_results').select(RESULT_COLS).eq('user_id', me).order('created_at'),
        supabase.from('user_counters').select('value').eq('user_id', me).eq('key', 'fox').maybeSingle(),
        supabase.from('profiles').select('id, display_name, showcase, title, show_badges, show_title, frame, avatar, avatar_color, crown'),
        supabase.from('user_titles').select('key').eq('user_id', me),
      ]);
      setAll((earned ?? []) as Earned[]);
      setPlayers(count ?? 0);
      setNames(new Map((profs ?? []).map((p) => [p.id as string, p.display_name as string])));
      setOwned((titles ?? []).map((t) => t.key as string));
      const p = (profs ?? []).find((x) => x.id === me);
      if (p) {
        setLook({
          badges: (p.showcase as string[]) ?? [],
          title: (p.title as string | null) ?? null,
          showBadges: p.show_badges !== false,
          showTitle: p.show_title !== false,
          frame: (p.frame as FrameKey | null) ?? null,
          avatar: (p.avatar as string | null) ?? null,
          avatarColor: (p.avatar_color as string | null) ?? null,
          crown: (p.crown as string[] | null) ?? null,
        });
      }
      if (game === 'quizpoker') {
        const { data: counters } = await supabase.from('user_counters').select('key, value').eq('user_id', me).in('key', QP_COUNTER_KEYS);
        const c = Object.fromEntries((counters ?? []).map((r) => [r.key as string, r.value as number]));
        setProgress({ qp_stammspieler: c.qp_rounds ?? 0, qp_dreiSiege: c.qp_wins ?? 0, qp_zehnSiege: c.qp_wins ?? 0, qp_serie: c.qp_streak ?? 0 });
        return;
      }
      if (game === 'poker') {
        const { data: counters } = await supabase.from('user_counters').select('key, value').eq('user_id', me).in('key', PK_COUNTER_KEYS);
        const c = Object.fromEntries((counters ?? []).map((r) => [r.key as string, r.value as number]));
        setProgress({ pk_stammspieler: c.pk_hands ?? 0, pk_dreiSiege: c.pk_wins ?? 0, pk_zehnSiege: c.pk_wins ?? 0 });
        return;
      }
      if (game === 'blackjack') {
        // Fortschritt aus den Zählern der Edge Function
        const { data: counters } = await supabase.from('user_counters').select('key, value').eq('user_id', me).in('key', BJ_COUNTER_KEYS);
        const c = Object.fromEntries((counters ?? []).map((r) => [r.key as string, r.value as number]));
        setProgress({
          bj_lauf: c.bj_streak ?? 0,
          bj_heisserTisch: c.bj_streak ?? 0,
          bj_doppelschlag: c.bj_bjStreak ?? 0,
          bj_dreifaltigkeit: c.bj_bjStreak ?? 0,
          bj_lehrbuch: c.bj_book ?? 0,
          bj_wandelndesLehrbuch: c.bj_book ?? 0,
          bj_stammspieler: c.bj_rounds ?? 0,
        });
        return;
      }
      const rows = (mine ?? []) as ResultLite[];
      const tableIds = [...new Set(rows.map((r) => r.table_id))];
      const { data: tables } = tableIds.length ? await supabase.from('game_results').select(RESULT_COLS).in('table_id', tableIds) : { data: [] };
      setProgress(achievementProgress(me, { mine: rows, tables: (tables ?? []) as ResultLite[], foxes: fox?.value ?? 0 }));
    })();
  }, [me, game]);

  const mineEarned = useMemo(() => new Map((all ?? []).filter((e) => e.user_id === me).map((e) => [e.key, e])), [all, me]);
  const holders = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const e of all ?? []) m.set(e.key, [...(m.get(e.key) ?? []), e.user_id]);
    return m;
  }, [all]);
  const points = achievementPoints(mineEarned.keys(), game);
  const spent = TITLES.filter((t) => owned.includes(t.key)).reduce((s, t) => s + t.cost, 0);
  const free = points - spent;
  // Sonderabzeichen schalten keine Rahmen frei
  const rarityDone = (r: Rarity) =>
    [...mineEarned.keys()].some((k) => ACHIEVEMENT_BY_KEY.get(k)?.rarity === r && !ACHIEVEMENT_BY_KEY.get(k)?.special);

  // Speichern: Vitrine/Titel und Rahmen/Avatar getrennt, jeweils mit Prüfung in der Datenbank
  const save = async (next: Partial<Look>) => {
    const v = { ...look, ...next };
    setLook(v);
    const showcaseChanged = 'badges' in next || 'title' in next || 'showBadges' in next || 'showTitle' in next;
    const { error } = showcaseChanged
      ? await supabase.rpc('set_showcase', { p_badges: v.badges, p_title: v.title, p_show_badges: v.showBadges, p_show_title: v.showTitle })
      : await supabase.rpc('set_cosmetics', { p_frame: v.frame, p_avatar: v.avatar, p_avatar_color: v.avatarColor });
    if (error) toast(await errorMessage(error), 'error');
  };
  const buy = async (key: string) => {
    const { error } = await supabase.rpc('buy_title', { p_key: key });
    if (error) {
      toast(await errorMessage(error), 'error');
      return false;
    }
    setOwned((o) => [...o, key]);
    return true;
  };
  const refund = async (key: string) => {
    const { error } = await supabase.rpc('refund_title', { p_key: key });
    if (error) {
      toast(await errorMessage(error), 'error');
      return false;
    }
    setOwned((o) => o.filter((k) => k !== key));
    if (look.title?.split(':')[0] === key) setLook((l) => ({ ...l, title: null }));
    toast('Kauf rückgängig gemacht – Punkte sind zurück', 'success');
    return true;
  };

  const close = [...ACHIEVEMENTS]
    .filter((a) => a.target && !mineEarned.has(a.key) && (progress[a.key] ?? 0) > 0 && (progress[a.key] ?? 0) < a.target)
    .sort((a, b) => (progress[b.key] ?? 0) / b.target! - (progress[a.key] ?? 0) / a.target!)
    .slice(0, 3);

  const shownTitle = peekTitle ?? (look.showTitle ? look.title : null);
  const rewards = useMyRewards(profilePage ? me : null);
  const seasonFrames = [...new Set((rewards ?? []).filter((r) => r.tier === 'champion' || r.tier === 'podium').map((r) => r.season))];
  const name = profile?.display_name ?? 'Du';

  return (
    <>
      {/* Kopf: Vorschau des Namensschilds und Punkte */}
      <header className="grid gap-6 md:grid-cols-[minmax(0,20rem)_1fr] md:items-end">
        <div>
          <p className="tag mb-2 text-[10px] text-white/45">So sehen dich die anderen</p>
          <VideoTile stream={null} name={name} avatar={look.avatar} avatarColor={look.avatarColor} className="aspect-[4/3] w-full">
            <Nametag
              className="absolute bottom-2 left-2 max-w-[92%]"
              name={name}
              title={shownTitle}
              badges={look.showBadges ? look.badges : []}
              frame={look.frame}
              crown={look.crown}
            />
          </VideoTile>
        </div>
        <div>
          <h1 className="display text-6xl sm:text-7xl">{profilePage ? 'Profil' : 'Trophäenschrank'}</h1>
          {profilePage ? (
            <p className="tag mt-1 text-[11px] text-white/50">Für alle Spiele · Abzeichen aus jedem Spiel, Rahmen und Avatar</p>
          ) : (
            <p className="tag mt-1 text-[11px] text-white/50">
              {game === 'doppelkopf' ? 'Doppelkopf · ' : `${GAME_LABEL[game]} · Punkte gelten nur für ${GAME_LABEL[game]}-Titel · `}
              <button onClick={openProfile} className="text-gold-300 hover:text-gold-400">
                Vitrine im Profil bearbeiten →
              </button>
            </p>
          )}
          {profilePage ? (
            <div className="mt-3 flex flex-wrap items-end gap-x-8 gap-y-3">
              {GAME_KEYS.map((g) => (
                <Link key={g} to={g === 'doppelkopf' ? '/erfolge' : `/${g}/erfolge`} className="group">
                  <div className="tag text-[10px] text-white/45">Erfolgspunkte {GAME_LABEL[g]}</div>
                  <div className="display text-5xl text-gold-300 tabular-nums group-hover:text-gold-400">{achievementPoints(mineEarned.keys(), g)}</div>
                  <div className="tag text-[10px] text-white/40">
                    {achievementsOf(g).filter((a) => mineEarned.has(a.key)).length}/{achievementsOf(g).length} Erfolge →
                  </div>
                </Link>
              ))}
            </div>
          ) : (
          <div className="mt-3 flex flex-wrap items-end gap-x-8 gap-y-3">
            <div>
              <div className="tag text-[10px] text-white/45">Erfolgspunkte</div>
              <div className="display text-5xl text-gold-300 tabular-nums">{points}</div>
              <div className="tag text-[10px] text-white/40">{free} frei für Titel</div>
            </div>
            <ul className="flex gap-3">
              {ORDER.slice().reverse().map((r) => {
                const total = ACHIEVEMENTS.filter((a) => a.rarity === r).length;
                const done = ACHIEVEMENTS.filter((a) => a.rarity === r && mineEarned.has(a.key)).length;
                return (
                  <li key={r} className="flex flex-col items-center gap-1" title={RARITIES[r].label}>
                    <svg viewBox="0 0 36 36" className="size-12 -rotate-90">
                      <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
                      <circle
                        cx="18"
                        cy="18"
                        r="15"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray={`${(done / total) * 94.2} 94.2`}
                        className={RARITY_TEXT[r]}
                      />
                    </svg>
                    <span className="tag text-[9px] text-white/55 tabular-nums">
                      {done}/{total}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          )}
        </div>
      </header>

      {/* Reiter */}
      <nav className={`mt-8 flex gap-1 border-b border-white/[0.08] ${profilePage ? 'hidden' : ''}`} role="tablist">
        {(['erfolge', 'shop', ...(isAdmin ? (['verleihen'] as const) : [])] as Tab[]).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`tag -mb-px border-b-2 px-4 py-2.5 text-[11px] transition-colors ${tab === t ? 'border-gold-400 text-white' : 'border-transparent text-white/50 hover:text-white'}`}
          >
            {t === 'erfolge'
              ? `Erfolge ${ACHIEVEMENTS.filter((a) => mineEarned.has(a.key)).length}/${ACHIEVEMENTS.length}`
              : t === 'shop'
                ? 'Titel-Shop'
                : 'Verleihen'}
          </button>
        ))}
      </nav>

      {tab === 'erfolge' && (
        <div className="pt-6">
          {/* Eigene Sparte: von Hand verliehene Sonderabzeichen */}
          {[...mineEarned.keys()].some((k) => specials.has(k)) && (
            <section className="mb-8">
              <h2 className="tag mb-3 text-[11px] text-fuchsia-200/80">Sonderabzeichen</h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[...mineEarned.keys()]
                  .filter((k) => specials.has(k))
                  .map((k) => {
                    const sp = specials.get(k)!;
                    return (
                      <li key={k} className="flex items-center gap-3 rounded-xl bg-gradient-to-br from-fuchsia-400/10 to-transparent p-3 ring-1 ring-fuchsia-300/25">
                        <AchievementBadge achievementKey={k} size={56} />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{sp.name}</span>
                          <span className="block text-xs text-white/60">{sp.description}</span>
                          <span className="tag mt-1 block text-[9px] text-white/40">
                            {new Date(mineEarned.get(k)!.earned_at).toLocaleDateString('de-DE')} · 0 Punkte
                          </span>
                        </span>
                      </li>
                    );
                  })}
              </ul>
            </section>
          )}
          {close.length > 0 && (
            <section className="mb-8">
              <h2 className="tag mb-3 text-[11px] text-white/60">Fast geschafft</h2>
              <ul className="grid gap-3 sm:grid-cols-3">
                {close.map((a) => (
                  <li key={a.key}>
                    <button className="flex w-full items-center gap-3 rounded-xl bg-white/[0.04] p-3 text-left ring-1 ring-white/[0.06] hover:bg-white/[0.07]" onClick={() => setDetail(a)}>
                      <AchievementBadge achievementKey={a.key} size={48} locked />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{a.name}</span>
                        <span className="mt-1 block h-1 overflow-hidden rounded-full bg-white/[0.08]">
                          <span className="block h-full rounded-full bg-gold-400" style={{ width: `${Math.min(1, (progress[a.key] ?? 0) / a.target!) * 100}%` }} />
                        </span>
                        <span className="tag text-[9px] text-white/45">
                          {progress[a.key]} / {a.target}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="mb-4 flex gap-1.5">
            {(['alle', 'frei', 'fehlt'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`tag rounded-full px-3 py-1 text-[10px] ${filter === f ? 'bg-white/15 text-white' : 'bg-white/[0.04] text-white/50 hover:text-white'}`}
              >
                {f === 'alle' ? 'Alle' : f === 'frei' ? 'Freigeschaltet' : 'Fehlt noch'}
              </button>
            ))}
          </div>

          {ORDER.map((rarity) => {
            const list = ACHIEVEMENTS.filter(
              (a) => a.rarity === rarity && (filter === 'alle' || (filter === 'frei') === mineEarned.has(a.key)),
            );
            if (!list.length) return null;
            return (
              <section key={rarity} className={`mb-6 rounded-2xl bg-gradient-to-br to-transparent p-4 ${RARITY_BG[rarity]}`}>
                <h2 className="tag mb-3 flex items-center gap-3 text-[11px]">
                  <span className={RARITY_TEXT[rarity]}>{RARITIES[rarity].label}</span>
                  <span className="text-white/35">je {RARITIES[rarity].points} Punkte</span>
                </h2>
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
                  {list.map((a) => {
                    const earned = mineEarned.has(a.key);
                    const hidden = a.secret && !earned && !(holders.get(a.key)?.length ?? 0);
                    return (
                      <li key={a.key}>
                        <button
                          onClick={() => setDetail(a)}
                          className="group flex w-full flex-col items-center gap-2 rounded-xl p-2 text-center transition hover:bg-white/[0.06]"
                        >
                          <span className="transition-transform group-hover:scale-110">
                            <AchievementBadge achievementKey={a.key} size={72} locked={!earned} />
                          </span>
                          <span className={`text-xs leading-tight ${earned ? 'text-white' : 'text-white/45'}`}>{hidden ? '???' : a.name}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {all === null && <p className="tag text-[11px] text-white/40">Lädt …</p>}
        </div>
      )}

      {tab === 'vitrine' && profilePage && <SeasonHall me={me} look={look} save={save} />}
      {tab === 'vitrine' && (
        <div className="grid gap-8 pt-6 lg:grid-cols-2">
          <section>
            <h2 className="mb-2 flex items-center justify-between text-sm font-medium">
              Vitrine · Abzeichen aus allen Spielen (bis zu 3)
              <Switch label="anzeigen" checked={look.showBadges} onChange={(v) => void save({ showBadges: v })} />
            </h2>
            {mineEarned.size === 0 ? (
              <p className="text-sm text-white/40">Noch keine Erfolge – die ersten kommen beim nächsten Spiel.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {[...mineEarned.keys()].map((k) => {
                  const on = look.badges.includes(k);
                  return (
                    <li key={k}>
                      <button
                        onClick={() => void save({ badges: on ? look.badges.filter((b) => b !== k) : look.badges.length < 3 ? [...look.badges, k] : look.badges })}
                        aria-pressed={on}
                        title={achievementDef(k)?.name}
                        className={`relative rounded-xl p-1.5 transition ${on ? 'bg-gold-400/20 ring-2 ring-gold-400' : 'bg-white/[0.04] hover:bg-white/10'}`}
                      >
                        <AchievementBadge achievementKey={k} size={48} />
                        {on && <Check className="absolute -top-1 -right-1 size-4 rounded-full bg-gold-400 p-0.5 text-felt-950" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <h2 className="mt-6 mb-2 text-sm font-medium">Rahmen</h2>
            <p className="mb-2 text-xs text-white/45">Mit dem ersten Erfolg einer Stufe schaltest du ihren Rahmen frei.</p>
            <ul className="flex flex-wrap gap-2">
              <li>
                <button onClick={() => void save({ frame: null })} className={`rounded-lg px-3 py-2 text-xs ${!look.frame ? 'bg-white/15 ring-1 ring-white/40' : 'bg-white/[0.04]'}`}>
                  Ohne
                </button>
              </li>
              {seasonFrames.map((n) => (
                <li key={`s${n}`}>
                  <button
                    onClick={() => void save({ frame: `season:${n}` })}
                    title={`Season-Rahmen S${n} – nur für das Podium dieser Season`}
                    className={`rounded-lg p-[2px] ${frameLook(`season:${n}`)!.className} ${look.frame === `season:${n}` ? 'ring-2 ring-white' : ''}`}
                    style={frameLook(`season:${n}`)!.style}
                  >
                    <span className="flex items-center gap-1.5 rounded-md bg-felt-950 px-3 py-1.5 text-xs">Season {n}</span>
                  </button>
                </li>
              ))}
              {FRAMES.map((f) => {
                const unlocked = rarityDone(f.rarity);
                return (
                  <li key={f.key}>
                    <button
                      disabled={!unlocked}
                      onClick={() => void save({ frame: f.key })}
                      title={unlocked ? f.name : `Freischalten mit dem ersten Erfolg der Stufe ${RARITIES[f.rarity].label}`}
                      className={`rounded-lg p-[2px] ${FRAME_STYLE[f.key]} ${look.frame === f.key ? 'ring-2 ring-white' : ''} disabled:opacity-35`}
                    >
                      <span className="flex items-center gap-1.5 rounded-md bg-felt-950 px-3 py-1.5 text-xs">
                        {!unlocked && <Lock className="size-3" />}
                        {f.name}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-sm font-medium">Avatar (wenn die Kamera aus ist)</h2>
            <ul className="flex flex-wrap gap-1.5">
              <li>
                <button onClick={() => void save({ avatar: null })} className={`grid size-10 place-items-center rounded-full text-sm font-bold ${!look.avatar ? 'ring-2 ring-gold-400' : ''} bg-white/10`}>
                  {name.slice(0, 1).toUpperCase()}
                </button>
              </li>
              {Object.entries(AVATARS).map(([k, Icon]) => (
                <li key={k}>
                  <button onClick={() => void save({ avatar: k })} className={`grid size-10 place-items-center rounded-full bg-white/10 ${look.avatar === k ? 'ring-2 ring-gold-400' : ''}`} aria-label={k}>
                    <Icon className="size-5" />
                  </button>
                </li>
              ))}
            </ul>
            <h3 className="mt-4 mb-2 text-xs text-white/55">Farbe</h3>
            <ul className="flex flex-wrap gap-1.5">
              {AVATAR_COLORS.map((c) => (
                <li key={c}>
                  <button onClick={() => void save({ avatarColor: c })} className={`size-8 rounded-full ${look.avatarColor === c ? 'ring-2 ring-white' : ''}`} style={{ background: c }} aria-label={`Farbe ${c}`} />
                </li>
              ))}
            </ul>
          </section>

          <section className="lg:col-span-2">
            <h2 className="text-sm font-medium">Nur für dich</h2>
            <p className="mb-3 text-xs text-white/45">Siehst nur du. Jede Variante schaltet ein bestimmter Erfolg frei – fahr über ein Schloss, um zu sehen, welcher.</p>
            <div className="grid gap-6 md:grid-cols-3">
              <Picker
                label="Kartenrücken"
                items={CARD_BACKS}
                value={prefs.cardBack}
                earned={mineEarned}
                onPick={(k) => setPref('cardBack', k)}
                render={(k) => <img src={k === 'blue' ? `${import.meta.env.BASE_URL}cards/back.svg` : cardBackSvg(k)} alt="" className="h-14 w-10 rounded-[3px]" />}
              />
              <Picker
                label="Filzfarbe"
                items={FELTS}
                value={prefs.felt}
                earned={mineEarned}
                onPick={(k) => setPref('felt', k)}
                render={(k) => <span className="block size-10 rounded-full" style={{ background: FELT_SWATCH[k] }} />}
              />
              <Picker
                label="Konfetti"
                items={CONFETTI}
                value={prefs.confetti}
                earned={mineEarned}
                onPick={(k) => setPref('confetti', k)}
                render={(k) => (
                  <span className="flex size-10 flex-wrap items-center justify-center gap-0.5">
                    {CONFETTI.find((c) => c.key === k)!.colors.slice(0, 4).map((c, i) => (
                      <span key={i} className={`size-2.5 ${k === 'stars' ? 'rotate-45' : 'rounded-[1px]'}`} style={{ background: c }} />
                    ))}
                  </span>
                )}
              />
            </div>
            <h3 className="mt-6 mb-2 text-xs text-white/55">Zusätzliche Reaktionen (sehen alle am Tisch)</h3>
            <ul className="flex flex-wrap gap-2">
              {EXTRA_REACTIONS.map((r) => {
                const has = !r.unlock || mineEarned.has(r.unlock);
                return (
                  <li
                    key={r.key}
                    title={has ? 'Freigeschaltet' : `Freischalten mit „${ACHIEVEMENT_BY_KEY.get(r.unlock!)?.name}“`}
                    className={`tag flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] ${has ? 'bg-gold-400/15 text-gold-200' : 'bg-white/[0.04] text-white/40'}`}
                  >
                    {!has && <Lock className="size-3" />}
                    {r.label}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}

      {tab === 'verleihen' && isAdmin && (
        <AwardSpecial people={[...names.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))} />
      )}

      {tab === 'shop' && (
        <>
          <div className="flex justify-end pt-4">
            <Switch label="Titel anzeigen" checked={look.showTitle} onChange={(v) => void save({ showTitle: v })} />
          </div>
          <TitleShop
            owned={owned}
            free={free}
            name={name}
            look={look}
            game={game}
            earned={[...mineEarned.keys()].filter((k) => !specials.has(k) && gameOfAchievement(k) === game)}
            onBuy={buy}
            onRefund={refund}
            onWear={(key) => void save({ title: key, ...(key ? { showTitle: true } : {}) })}
            onPeek={setPeekTitle}
          />
        </>
      )}

      {/* Details zu einem Erfolg */}
      <AnimatePresence>
        {detail && (
          <motion.div
            className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDetail(null)}
          >
            <motion.div
              className="panel relative w-full max-w-sm p-6 text-center"
              initial={{ scale: 0.9, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button className="btn-ghost absolute top-2 right-2 p-1.5" onClick={() => setDetail(null)} aria-label="Schließen">
                <X className="size-5" />
              </button>
              {(() => {
                const earned = mineEarned.get(detail.key);
                const who = holders.get(detail.key) ?? [];
                const hidden = detail.secret && !earned && !who.length;
                return (
                  <>
                    <div className="mx-auto w-fit">
                      <AchievementBadge achievementKey={detail.key} size={140} locked={!earned} />
                    </div>
                    <p className={`tag mt-4 text-[10px] ${RARITY_TEXT[detail.rarity]}`}>
                      {RARITIES[detail.rarity].label} · {RARITIES[detail.rarity].points} Punkte
                    </p>
                    <h3 className="display mt-1 text-4xl">{hidden ? '???' : detail.name}</h3>
                    <p className="mt-1 text-sm text-white/65">{hidden ? 'Geheimer Erfolg – noch hat ihn niemand geschafft.' : detail.description}</p>
                    {detail.target && !earned && (
                      <p className="tag mt-3 text-[10px] text-white/50">
                        Fortschritt {Math.min(detail.target, progress[detail.key] ?? 0)} / {detail.target}
                      </p>
                    )}
                    {earned && <p className="tag mt-3 text-[10px] text-gold-300">Freigeschaltet am {new Date(earned.earned_at).toLocaleDateString('de-DE')}</p>}
                    <p className="tag mt-3 text-[10px] text-white/45">
                      {players ? `${Math.round((who.length / players) * 100)} % der Runde` : ''}
                      {who.length > 0 && ` · ${who.map((u) => names.get(u) ?? '?').join(', ')}`}
                    </p>
                  </>
                );
              })()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

const FELT_SWATCH: Record<string, string> = {
  green: 'radial-gradient(circle, #2c5e4a, #10261e)',
  blue: 'radial-gradient(circle, #2b4a7a, #0e1d38)',
  bordeaux: 'radial-gradient(circle, #6e2433, #2c0d14)',
  black: 'radial-gradient(circle, #2a2a2e, #0e0e10)',
};

/** Auswahl mit Schloss für noch nicht freigeschaltete Varianten */
function Picker({
  label,
  items,
  value,
  earned,
  onPick,
  render,
}: {
  label: string;
  items: Unlockable[];
  value: string;
  earned: Map<string, unknown>;
  onPick: (key: string) => void;
  render: (key: string) => ReactNode;
}) {
  return (
    <div>
      <h3 className="mb-2 text-xs text-white/55">{label}</h3>
      <ul className="flex flex-wrap gap-2">
        {items.map((it) => {
          const has = !it.unlock || earned.has(it.unlock);
          return (
            <li key={it.key}>
              <button
                disabled={!has}
                onClick={() => onPick(it.key)}
                title={has ? it.name : `${it.name} – freischalten mit „${ACHIEVEMENT_BY_KEY.get(it.unlock!)?.name}“`}
                className={`relative rounded-lg p-1.5 transition ${value === it.key ? 'bg-gold-400/20 ring-2 ring-gold-400' : 'bg-white/[0.04] hover:bg-white/10'} disabled:cursor-not-allowed`}
              >
                <span className={has ? '' : 'opacity-30 grayscale'}>{render(it.key)}</span>
                {!has && <Lock className="absolute top-1/2 left-1/2 size-4 -translate-x-1/2 -translate-y-1/2 text-white/80" />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Profil: laufende Season je Spiel und die Ehrenhalle mit allen Season-Platzierungen */
function SeasonHall({ me, look, save }: { me: string | null; look: Look; save: (next: Partial<Look>) => Promise<void> }) {
  const { current } = useSeasons();
  const rewards = useMyRewards(me);
  return (
    <section className="grid gap-6 pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div>
        <h2 className="mb-2 text-sm font-medium">{current ? `Season ${current.id} · läuft` : 'Season'}</h2>
        <div className="grid grid-cols-2 gap-3">
          {(['doppelkopf', 'blackjack', 'poker', 'quizpoker'] as const).map((g) => (
            <MySeasonTile key={g} game={g} season={current?.id ?? null} me={me} />
          ))}
        </div>
      </div>
      <div>
        <h2 className="mb-2 text-sm font-medium">Ehrenhalle</h2>
        {rewards === null ? (
          <p className="tag text-[11px] text-white/40">Lädt …</p>
        ) : rewards.length === 0 ? (
          <p className="text-sm text-white/45">Noch keine Platzierung. Am Ende jeder Season gibt es Abzeichen, für das Podium einen eigenen Rahmen und für Platz 1 Titel und Krone.</p>
        ) : (
          <ul className="divide-y divide-white/[0.06] rounded-xl bg-white/[0.03] ring-1 ring-white/[0.06]">
            {rewards.map((r: SeasonReward) => {
              const titleKey = seasonTitleKey(r.game, r.season);
              const wearing = look.title === titleKey;
              return (
                <li key={`${r.season}-${r.game}`} className="flex items-center gap-3 px-3 py-2.5">
                  <SeasonCoin season={r.season} tier={r.tier} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      Season {r.season} · {GAME_LABEL[r.game]}
                    </span>
                    <span className="tag block text-[10px] text-white/50">
                      Platz {r.rank} · {TIER_LABEL[r.tier]} · {r.points > 0 ? '+' : ''}
                      {r.points.toLocaleString('de-DE')} {UNIT[r.game].points}
                    </span>
                  </span>
                  {r.tier === 'champion' && (
                    <button
                      className={`tag rounded-md px-2 py-1 text-[10px] ${wearing ? 'bg-gold-400/20 text-gold-200' : 'btn-ghost'}`}
                      onClick={() => void save({ title: wearing ? null : titleKey, showTitle: true })}
                    >
                      {wearing ? 'Titel trägst du' : 'Titel tragen'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function MySeasonTile({ game, season, me }: { game: SeasonGame; season: number | null; me: string | null }) {
  const rows = useSeasonStandings(game, season);
  const mine = rows?.find((r) => r.user_id === me);
  return (
    <div className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06]">
      <div className="tag text-[10px] text-white/45">{GAME_LABEL[game]}</div>
      <div className="display mt-1 text-3xl tabular-nums">{rows === null ? '…' : mine?.rank ? `Platz ${mine.rank}` : '–'}</div>
      <div className="text-xs text-white/50 tabular-nums">
        {mine ? `${mine.points > 0 ? '+' : ''}${mine.points.toLocaleString('de-DE')} ${UNIT[game].points} · ${mine.played} ${UNIT[game].played}` : 'Noch nicht gespielt'}
      </div>
    </div>
  );
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-white/60">
      {label}
      <input type="checkbox" className="accent-gold-400" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function AchievementsPage({ game = 'doppelkopf' }: { game?: GameKey }) {
  return (
    <div className="felt min-h-full">
      <TopBar game={game} />
      <main className="mx-auto max-w-5xl px-4 pt-4 pb-20">
        <AchievementsContent game={game} />
      </main>
    </div>
  );
}
