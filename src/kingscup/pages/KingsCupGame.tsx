import { useCallback, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { sound } from '../../lib/sound';
import { Board, EditPlayers } from '../components/Board';
import { useKcHead, useWakeLock } from '../device';
import { currentPlayer, type KcGame, newRound, setPlayers } from '../engine';
import { loadDeck, loadSetup, saveSetup, useGame } from '../store';

/** King's Cup auf einem Handy: Spielstand im Browser */
export function KingsCupGame() {
  useKcHead("King's Cup · Ace of Spades");
  useWakeLock();
  const navigate = useNavigate();
  const [game, setGameRaw] = useGame();
  const gameRef = useRef(game);
  const [error, setError] = useState<string | null>(null);
  const setGame = useCallback(
    (g: KcGame | null) => {
      gameRef.current = g;
      setGameRaw(g);
    },
    [setGameRaw],
  );

  const apply = (fn: (g: KcGame) => KcGame) => {
    const g = gameRef.current;
    if (!g) return null;
    try {
      const next = fn(g);
      if (next !== g) setGame(next);
      return next;
    } catch (e) {
      setError((e as Error).message);
      window.setTimeout(() => setError(null), 2600);
      return null;
    }
  };

  if (!game) return <Navigate to="/kingscup" replace />;

  return (
    <>
      <Board
        game={game}
        apply={apply}
        onLobby={() => navigate('/kingscup')}
        onAgain={() => {
          setGame(newRound(game, loadDeck(), Math.random));
          sound.deal(8);
        }}
        onEndGame={() => {
          setGame(null);
          navigate('/kingscup');
        }}
        editPlayers={
          <EditPlayers
            players={game.players}
            turnId={currentPlayer(game).id}
            onChange={(players) => {
              const next = apply((g) => setPlayers(g, players));
              if (next) saveSetup({ ...loadSetup(), players: next.players });
            }}
          />
        }
      />
      {error && <KcToast text={error} />}
    </>
  );
}

export function KcToast({ text }: { text: string }) {
  return (
    <div role="status" className="fixed top-[max(env(safe-area-inset-top),16px)] left-1/2 z-[80] max-w-[90vw] -translate-x-1/2 rounded-xl bg-kc-drink px-4 py-2 text-[14px] font-semibold text-kc-900">
      {text}
    </div>
  );
}
