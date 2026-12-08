import { Link } from 'react-router-dom';

/** Übersicht der Landing-Page-Entwürfe */
export function LabIndex() {
  const items = [
    ['/lab/orbit', 'Orbit', 'Vier Holo-Karten kreisen im Raum'],
    ['/lab/tisch', 'Der Tisch', 'Samttisch unter dem Spotlicht'],
    ['/lab/sturm', 'Kartensturm', 'Ein Schwarm formt das Spiel'],
    ['/lab/salon', 'Salon', 'Spotlicht, schwebende Karten, ein Raum der lebt'],
    ['/lab/saloon', 'Saloon-Fahrt', 'Von Tisch zu Tisch, jedes Spiel als Szene'],
    ['/lab/leinwand', 'A · Vier Leinwände', 'Vier Filmstreifen, einer öffnet sich'],
    ['/lab/titel', 'B · Titelsequenz', 'Grafischer Filmvorspann, Scherenschnitt'],
    ['/lab/kino', 'B2 · Titelsequenz, Kino', 'Scherenschnitt mit Lichtkegel, Staub, Belichtung'],
    ['/lab/holo', 'C · Holo-Karten', 'Sammelkarten vor Filmkulisse'],
  ];
  return (
    <div className="grid h-full place-items-center bg-black p-8 text-white">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([to, t, d]) => (
          <Link key={to} to={to} className="rounded-2xl bg-white/5 p-6 ring-1 ring-white/10 hover:bg-white/10">
            <span className="display block text-4xl">{t}</span>
            <span className="text-sm text-white/60">{d}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
