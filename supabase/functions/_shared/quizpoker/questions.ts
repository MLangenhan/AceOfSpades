// Quiz-Poker: Schätzfragen. Jede Frage hat eine Zahl als Antwort und zwei Hinweise,
// die nach der ersten und zweiten Setzrunde aufgedeckt werden.
// Antworten möglichst über 200 und kein Allgemeinwissen, damit nicht viele genau richtig liegen.
// Steht „gerundet“ in der Frage, sagt sie auch, worauf (ganze Zahl, Hundert, Tausend …).
// Die ID hängt am Fragetext: Umsortieren und Streichen ändert die übrigen IDs nicht.

export interface QpQuestion {
  id: string;
  text: string;
  answer: number;
  unit?: string;
  category?: string;
  hints: [string, string];
  source?: string;
}

type Row = [category: string, text: string, answer: number, unit: string, hint1: string, hint2: string];

const ROWS: Row[] = [
  // ---------- Geografie ----------
  ['Geografie', 'Wie lang ist der Rhein?', 1233, 'km', 'Er fließt durch sechs Länder.', 'Er ist kürzer als die Donau (2.857 km), aber länger als die Elbe (1.094 km).'],
  ['Geografie', 'Wie lang ist die Donau?', 2857, 'km', 'Sie ist nach der Wolga der zweitlängste Fluss Europas.', 'Die Wolga ist rund 3.530 km lang.'],
  ['Geografie', 'Wie lang ist der Nil?', 6650, 'km', 'Er gilt meist als längster Fluss der Welt.', 'Der Amazonas wird mit rund 6.400 km angegeben.'],
  ['Geografie', 'Wie groß ist die Fläche Deutschlands (in km²)?', 357600, 'km²', 'Deutschland ist das viertgrößte Land der EU.', 'Frankreich (ohne Übersee) ist rund 550.000 km² groß.'],
  ['Geografie', 'Wie tief ist der Bodensee an seiner tiefsten Stelle?', 251, 'm', 'Er ist der größte See Deutschlands.', 'Er ist tiefer als 200 m.'],
  ['Geografie', 'Wie lang ist die Chinesische Mauer insgesamt mit allen Abschnitten (in km, laut chinesischer Vermessung 2012)?', 21196, 'km', 'Die Vermessung zählte alle Mauerabschnitte aus verschiedenen Dynastien.', 'Es ist mehr als der halbe Erdumfang (40.075 km).'],
  ['Geografie', 'Wie hoch ist der Kilimandscharo?', 5895, 'm', 'Er ist der höchste Berg Afrikas.', 'Der Mont Blanc ist 4.805 m hoch.'],
  ['Geografie', 'Wie tief ist der Marianengraben an der tiefsten Stelle?', 10935, 'm', 'Er liegt im Pazifik.', 'Der Everest würde mit über 2 km Wasser darüber hineinpassen.'],
  ['Geografie', 'Wie viele Inseln gehören zu Indonesien (ungefähr, offiziell registriert)?', 17000, '', 'Indonesien ist der größte Inselstaat der Welt.', 'Die Philippinen haben rund 7.600 Inseln.'],
  ['Geografie', 'Wie lang ist die Küstenlinie Deutschlands an Nord- und Ostsee zusammen (in km)?', 2389, 'km', 'Die Ostseeküste ist länger als die Nordseeküste.', 'Es sind mehr als 2.000 km.'],
  ['Geografie', 'Wie hoch liegt La Paz, der Regierungssitz Boliviens (Stadtzentrum)?', 3640, 'm', 'Es ist der höchstgelegene Regierungssitz der Welt.', 'Höher als die Zugspitze.'],
  ['Geografie', 'Wie groß ist die Fläche des Saarlands (in km²)?', 2570, 'km²', 'Es ist das kleinste Flächenland Deutschlands.', 'Es wird gern als Vergleichsmaß benutzt: "so groß wie x Saarländer".'],
  ['Geografie', 'Wie hoch ist der höchste Wasserfall der Erde, der Salto Ángel in Venezuela (Fallhöhe gesamt)?', 979, 'm', 'Er ist rund 16-mal so hoch wie die Niagarafälle.', 'Fast einen Kilometer.'],
  ['Geografie', 'Wie viele Kilometer Autobahn hat Deutschland (ungefähr, 2023)?', 13200, 'km', 'Das deutsche Autobahnnetz ist eines der dichtesten der Welt.', 'Es sind mehr als 10.000 km.'],

  // ---------- Geschichte ----------
  ['Geschichte', 'In welchem Jahr landete der erste Mensch auf dem Mond?', 1969, '', 'Es war die Mission Apollo 11.', 'Es war im selben Jahrzehnt wie der Bau der Berliner Mauer.'],
  ['Geschichte', 'In welchem Jahr druckte Gutenberg die erste Bibel fertig (ungefähr)?', 1454, '', 'Es war Mitte des 15. Jahrhunderts in Mainz.', 'Rund 40 Jahre vor der Entdeckung Amerikas.'],
  ['Geschichte', 'Wie viele Tage dauerte die Berlin-Blockade (1948/49) ungefähr?', 322, 'Tage', 'Versorgt wurde West-Berlin über die Luftbrücke.', 'Fast ein Jahr.'],
  ['Geschichte', 'In welchem Jahr wurde die Cheops-Pyramide ungefähr fertiggestellt (v. Chr.)?', 2560, 'v. Chr.', 'Sie ist das älteste der sieben antiken Weltwunder.', 'Mehr als 2.000 Jahre vor Christus.'],
  ['Geschichte', 'In welchem Jahr wurde das Brandenburger Tor fertiggestellt?', 1791, '', 'Gebaut wurde es unter Friedrich Wilhelm II.', 'Kurz nach Beginn der Französischen Revolution.'],
  ['Geschichte', 'In welchem Jahr wurde der Kölner Dom fertiggestellt?', 1880, '', 'Der Bau begann bereits 1248.', 'Es war im 19. Jahrhundert, nach der Reichsgründung.'],
  ['Geschichte', 'In welchem Jahr wurde Albert Einstein geboren?', 1879, '', 'Er wurde in Ulm geboren.', 'Seine Relativitätstheorie veröffentlichte er 1905 als junger Mann.'],
  ['Geschichte', 'In welchem Jahr schickte die Sowjetunion den ersten Satelliten (Sputnik 1) ins All?', 1957, '', 'Das löste den "Sputnik-Schock" in den USA aus.', 'Zwölf Jahre vor der Mondlandung.'],
  ['Geschichte', 'In welchem Jahr wurde die erste E-Mail verschickt?', 1971, '', 'Ray Tomlinson verwendete dabei das @-Zeichen.', 'Zwei Jahre nach der Mondlandung.'],
  ['Geschichte', 'In welchem Jahr wurde das Bürgerliche Gesetzbuch (BGB) in Kraft gesetzt?', 1900, '', 'Es trat an einem 1. Januar in Kraft.', 'Genau zur Jahrhundertwende.'],
  ['Geschichte', 'Wie viele Tage dauerte die Belagerung Leningrads im Zweiten Weltkrieg ungefähr?', 872, 'Tage', 'Sie dauerte von 1941 bis 1944.', 'Mehr als zwei Jahre.'],

  // ---------- Natur und Tiere ----------
  ['Tiere', 'Wie alt kann ein Grönlandhai werden (in Jahren, Schätzung)?', 400, 'Jahre', 'Er gilt als langlebigstes Wirbeltier.', 'Er wächst nur etwa 1 cm pro Jahr.'],
  ['Tiere', 'Wie schwer ist ein Straußenei ungefähr (in Gramm)?', 1400, 'g', 'Es ist das größte Ei eines lebenden Vogels.', 'Es entspricht rund 24 Hühnereiern.'],
  ['Tiere', 'Wie viele Arten von Säugetieren gibt es (ungefähr, beschrieben)?', 6500, '', 'Fast ein Viertel davon sind Fledermäuse.', 'Es sind mehr als 5.000.'],
  ['Tiere', 'Wie viele Kilometer legt eine Küstenseeschwalbe pro Jahr zurück (ungefähr)?', 70000, 'km', 'Sie pendelt zwischen Arktis und Antarktis.', 'Mehr als der Erdumfang.'],
  ['Tiere', 'Wie viele Federn hat ein Schwan ungefähr?', 25000, '', 'Er hat mehr Federn als die meisten anderen Vögel.', 'Ein Kolibri hat rund 1.000 Federn.'],
  ['Tiere', 'Wie viele Stacheln hat ein Igel ungefähr?', 7000, '', 'Die Stacheln sind umgewandelte Haare.', 'Es sind mehrere Tausend.'],
  ['Natur', 'Wie alt ist der älteste bekannte Baum (Einzelbaum, Kiefer "Methuselah", in Jahren)?', 4800, 'Jahre', 'Er steht in Kalifornien.', 'Er war schon alt, als die Pyramiden gebaut wurden.'],
  ['Natur', 'Wie viele Liter Wasser kann eine ausgewachsene Buche an einem Sommertag verdunsten (ungefähr)?', 400, 'l', 'Große Bäume sind wie natürliche Klimaanlagen.', 'Mehr als eine Badewanne (150 l).'],
  ['Natur', 'Wie heiß wird die Lava eines Vulkans typischerweise maximal (°C)?', 1200, '°C', 'Je heißer, desto flüssiger.', 'Heißer als 1.000 °C.'],

  // ---------- Wissenschaft und Weltraum ----------
  ['Weltraum', 'Wie weit ist der Mond im Durchschnitt von der Erde entfernt (in km, auf Hundert gerundet)?', 384400, 'km', 'Licht braucht etwa 1,3 Sekunden dorthin.', 'Rund 30 Erddurchmesser.'],
  ['Weltraum', 'Wie viele Erdtage dauert ein Jahr auf dem Mars (auf ganze Tage gerundet)?', 687, 'Tage', 'Der Mars ist weiter von der Sonne entfernt als die Erde.', 'Knapp zwei Erdjahre.'],
  ['Weltraum', 'Wie heiß ist die Oberfläche der Sonne (°C, ungefähr)?', 5500, '°C', 'Ihr Kern ist rund 15 Millionen Grad heiß.', 'Heißer als 5.000 °C.'],
  ['Weltraum', 'Wie viele Erden würden ungefähr in die Sonne passen?', 1300000, '', 'Der Sonnendurchmesser ist rund 109-mal der Erddurchmesser.', 'Über eine Million.'],
  ['Weltraum', 'Wie schnell fliegt die ISS (km/h, auf Tausend gerundet)?', 28000, 'km/h', 'Sie umrundet die Erde in rund 90 Minuten.', 'Mehr als 20.000 km/h.'],
  ['Weltraum', 'In welcher Höhe fliegt die ISS ungefähr (km)?', 400, 'km', 'Ab 100 km beginnt laut Definition der Weltraum.', 'Etwa so weit, wie Berlin und Frankfurt am Main auseinanderliegen (gut 420 km Luftlinie) – ein bisschen weniger.'],
  ['Weltraum', 'Wie lange dauert ein Tag auf der Venus (in Erdtagen, auf ganze Tage gerundet)?', 243, 'Tage', 'Die Venus dreht sich sehr langsam und rückwärts.', 'Ein Venustag ist länger als ein Venusjahr (225 Tage).'],
  ['Wissenschaft', 'Wie schnell ist der Schall in Luft (m/s bei 20 °C, auf ganze m/s gerundet)?', 343, 'm/s', 'Bei Gewitter: drei Sekunden je Kilometer.', 'Mehr als 300 m/s.'],
  ['Körper', 'Wie viele Muskeln hat der menschliche Körper (ungefähr)?', 650, '', 'Der größte ist der Gesäßmuskel.', 'Mehr als 600.'],
  ['Körper', 'Wie viel wiegt ein menschliches Gehirn durchschnittlich (g)?', 1350, 'g', 'Es verbraucht etwa 20 % der Energie des Körpers.', 'Mehr als ein Kilogramm.'],
  ['Wissenschaft', 'Wie tief ist das tiefste Bohrloch der Welt (Kola, in Metern)?', 12262, 'm', 'Es liegt in Russland nahe Norwegen.', 'Tiefer als der Marianengraben.'],
  ['Wissenschaft', 'Bei wie viel Grad Celsius schmilzt Eisen?', 1538, '°C', 'Gold schmilzt bei 1.064 °C.', 'Mehr als 1.500 °C.'],

  // ---------- Technik ----------
  ['Technik', 'Wie hoch ist der Berliner Fernsehturm (mit Antenne)?', 368, 'm', 'Er ist das höchste Bauwerk Deutschlands.', 'Höher als der Eiffelturm (330 m).'],
  ['Technik', 'Wie hoch ist der Eiffelturm (mit Antennen, heute)?', 330, 'm', 'Bei der Eröffnung 1889 war er 312 m hoch.', 'Mehr als 300 m.'],
  ['Technik', 'Wie hoch ist der Burj Khalifa in Dubai?', 828, 'm', 'Er ist das höchste Gebäude der Welt.', 'Mehr als doppelt so hoch wie der Eiffelturm.'],
  ['Technik', 'Wie viele Passagiere passen maximal in einen Airbus A380 (zugelassen)?', 853, '', 'Er ist das größte Passagierflugzeug der Welt.', 'In der Praxis sind meist 500–600 Sitze eingebaut.'],
  ['Technik', 'Wie schnell fuhr der schnellste Zug der Welt im Rekord (Magnetschwebebahn, km/h)?', 603, 'km/h', 'Der Rekord wurde 2015 in Japan aufgestellt.', 'Mehr als 600 km/h.'],
  ['Technik', 'Wie viele Transistoren hatte der erste Mikroprozessor Intel 4004 (1971)?', 2300, '', 'Er war für einen Taschenrechner gedacht.', 'Heutige Chips haben Milliarden.'],
  ['Technik', 'Wie hoch fliegen Linienflugzeuge typischerweise (in Metern Reiseflughöhe)?', 11000, 'm', 'Dort ist es etwa −55 °C kalt.', 'Höher als der Everest.'],
  ['Technik', 'Wie viele Kilometer Schienen hat die Deutsche Bahn ungefähr (Streckennetz)?', 33400, 'km', 'Es ist das längste Schienennetz Europas.', 'Mehr als 30.000 km.'],
  ['Technik', 'Wie lang ist die Golden Gate Bridge (Gesamtlänge in Metern)?', 2737, 'm', 'Ihre Hauptspannweite beträgt 1.280 m.', 'Mehr als zwei Kilometer.'],
  ['Technik', 'Wie viele Container passen auf die größten Containerschiffe (TEU, ungefähr)?', 24000, 'TEU', 'TEU heißt: Standardcontainer mit 20 Fuß Länge.', 'Mehr als 20.000.'],

  // ---------- Sport ----------
  ['Sport', 'Wie hoch ist der Weltrekord im Hochsprung der Männer (in cm)?', 245, 'cm', 'Er ist von 1993 und hält bis heute.', 'Höher als 2,40 m.'],
  ['Sport', 'Wie weit ist der Weltrekord im Weitsprung der Männer (in cm)?', 895, 'cm', 'Mike Powell sprang ihn 1991.', 'Knapp unter 9 m.'],
  ['Sport', 'Wie lang ist die Tour de France ungefähr (km, typische Gesamtlänge)?', 3400, 'km', 'Sie dauert drei Wochen mit 21 Etappen.', 'Mehr als 3.000 km.'],
  ['Sport', 'Wie viele Bundesligatore schoss Gerd Müller insgesamt?', 365, '', 'Er hält damit bis heute den Rekord.', 'So viele wie Tage im Jahr.'],
  ['Sport', 'Wie viele Dimples (Dellen) hat ein typischer Golfball ungefähr?', 350, '', 'Sie verringern den Luftwiderstand.', 'Zwischen 300 und 400.'],
  ['Sport', 'Wie schwer ist ein offizieller Fußball (Gramm, Höchstwert)?', 450, 'g', 'Erlaubt sind 410 bis 450 g.', 'Weniger als ein halbes Kilo.'],
  ['Sport', 'Wie hoch hängt ein Basketballkorb (cm)?', 305, 'cm', 'Das sind genau 10 Fuß.', 'Etwas über 3 m.'],

  // ---------- Kultur und Medien ----------
  ['Kultur', 'Wie viele Seiten hat der erste Harry-Potter-Band in der deutschen Erstausgabe ungefähr?', 335, 'Seiten', 'Er erschien 1998 auf Deutsch.', 'Der siebte Band hat über 700 Seiten.'],
  ['Kultur', 'Wie viele Folgen hat die Serie "Friends"?', 236, '', 'Sie lief zehn Staffeln lang.', 'Mehr als 200.'],
  ['Kultur', 'Wie viele Tatort-Folgen gab es bis Ende 2023 ungefähr?', 1250, '', 'Die erste lief 1970.', 'Mehr als 1.000.'],
  ['Kultur', 'Wie viele Bilder malte Vincent van Gogh ungefähr (Gemälde)?', 860, '', 'Zu Lebzeiten verkaufte er kaum eines.', 'Mehr als 800.'],
  ['Kultur', 'In welchem Jahr kam der erste Star-Wars-Film ins Kino (USA)?', 1977, '', 'Er heißt heute "Episode IV".', 'Ende der 70er.'],
  ['Kultur', 'Wie viele Stimmen bekam Deutschland beim ESC-Sieg 2010 ("Satellite")?', 246, 'Punkte', 'Gesungen hat Lena.', 'Mehr als 200 Punkte.'],
  ['Kultur', 'Wie viele Simpsons-Folgen gab es bis Ende 2023 ungefähr?', 760, '', 'Die Serie läuft seit 1989.', 'Mehr als 700.'],

  // ---------- Essen und Alltag ----------
  ['Alltag', 'Wie viele Kalorien hat ein Liter Vollmilch (3,5 %) ungefähr?', 640, 'kcal', 'Fettarme Milch hat etwa 470 kcal.', 'Mehr als 600 kcal.'],
  ['Alltag', 'Wie viele Brotsorten gibt es in Deutschland (im Brotregister, ungefähr)?', 3200, '', 'Die deutsche Brotkultur ist UNESCO-Kulturerbe.', 'Mehr als 3.000.'],
  ['Alltag', 'Wie viele Eier legt ein Legehuhn im Jahr ungefähr?', 300, '', 'Wildhühner legen nur etwa 20.', 'Fast eins pro Tag.'],
  ['Alltag', 'Wie viele Sorten Pasta gibt es in Italien ungefähr (Formen)?', 350, '', 'Viele Formen haben regionale Namen.', 'Mehr als 300.'],
  ['Alltag', 'Wie viele Kalorien hat ein Big Mac ungefähr?', 500, 'kcal', 'Er wurde 1967 erfunden.', 'Etwa ein Viertel des Tagesbedarfs.'],
  ['Alltag', 'Wie viele Kilometer fährt ein Pkw in Deutschland pro Jahr durchschnittlich?', 12700, 'km', 'Diesel fahren mehr als Benziner.', 'Mehr als 10.000 km.'],

  // ---------- Deutschland ----------
  ['Deutschland', 'Wie viele Stufen hat der Kölner Dom bis zur Aussichtsplattform des Südturms?', 533, 'Stufen', 'Die Plattform liegt auf rund 100 m Höhe.', 'Mehr als 500.'],
  ['Deutschland', 'Wie viele Schlösser und Burgen gibt es in Deutschland ungefähr?', 25000, '', 'Viele davon sind Ruinen.', 'Mehr als 20.000.'],
  ['Deutschland', 'Wie viele Seen gibt es in Mecklenburg-Vorpommern ungefähr (über 1 Hektar)?', 2000, '', 'Das Bundesland heißt auch "Land der tausend Seen".', 'Es sind sogar noch mehr.'],
  ['Deutschland', 'Wie viele Postleitzahlen gibt es in Deutschland ungefähr?', 8200, '', 'Fünfstellige Postleitzahlen gibt es seit 1993.', 'Mehr als 8.000.'],
  ['Deutschland', 'Wie viele Brücken hat Hamburg ungefähr?', 2500, '', 'Mehr als Venedig und Amsterdam zusammen.', 'Mehr als 2.000.'],
  ['Deutschland', 'Wie viele Kilometer lang ist die Grenze zwischen Deutschland und Österreich?', 815, 'km', 'Es ist die längste deutsche Außengrenze.', 'Mehr als 800 km.'],

  // ---------- Wirtschaft und Zahlen ----------

  // ---------- Sprache ----------
  ['Sprache', 'Wie viele Wörter hat der Duden ungefähr (Stichwörter, 29. Auflage)?', 151000, '', 'Mit jeder Auflage kommen Tausende dazu.', 'Mehr als 150.000.'],
  ['Sprache', 'Wie viele Sprachen werden weltweit gesprochen (ungefähr)?', 7000, '', 'Fast die Hälfte gilt als bedroht.', 'Mehrere Tausend.'],
  ['Sprache', 'Wie viele Schriftzeichen muss man ungefähr kennen, um eine chinesische Zeitung zu lesen?', 3000, '', 'Insgesamt gibt es über 50.000 Zeichen.', 'Mehrere Tausend.'],

  // ---------- Mischung ----------
  ['Wissen', 'Wie viele Kombinationen gibt es beim Lotto 6 aus 49 (ohne Superzahl)?', 13983816, '', 'Genau sind es 13.983.816.', 'Knapp 14 Millionen.'],
  ['Wissen', 'Wie viele mögliche Pokerhände (5 Karten aus 52) gibt es?', 2598960, '', 'Genau sind es 2.598.960.', 'Etwas mehr als 2,5 Millionen.'],
  ['Wissen', 'Wie viele verschiedene Blätter (10 Karten aus 32) kann ein Spieler beim Skat bekommen?', 64512240, '', '10 Karten aus 32.', 'Mehr als 60 Millionen.'],
  ['Wissen', 'Wie viele Sterne sind mit bloßem Auge am Nachthimmel sichtbar (beide Hemisphären, ungefähr)?', 9000, '', 'Von einem Ort aus sieht man nur einen Teil davon.', 'Mehrere Tausend.'],
  ['Wissen', 'Wie viele Sonnenstunden hat Deutschland im Jahr ungefähr (2023)?', 1750, 'h', 'Der Süden hat am meisten.', 'Mehr als 1.500.'],
  // ---------- Neu (Antworten über 200, nichts Allgemeinwissen) ----------
  ['Geografie', 'Wie hoch ist der Großglockner?', 3798, 'm', 'Er ist der höchste Berg Österreichs.', 'Er ist rund 800 m höher als die Zugspitze.'],
  ['Geografie', 'Wie hoch ist der Feldberg im Schwarzwald?', 1493, 'm', 'Er ist der höchste Berg Baden-Württembergs.', 'Knapp unter 1.500 m.'],
  ['Geografie', 'Wie hoch ist der Brocken im Harz?', 1141, 'm', 'Er ist der höchste Berg Norddeutschlands.', 'Etwas über 1.000 m.'],
  ['Geografie', 'Wie hoch ist der Watzmann (Mittelspitze)?', 2713, 'm', 'Er steht in den Berchtesgadener Alpen.', 'Er ist rund 250 m niedriger als die Zugspitze.'],
  ['Geografie', 'Wie hoch ist das Matterhorn?', 4478, 'm', 'Es steht an der Grenze zwischen der Schweiz und Italien.', 'Es ist gut 300 m niedriger als der Mont Blanc.'],
  ['Geografie', 'Wie hoch ist der Aconcagua in Argentinien?', 6961, 'm', 'Er ist der höchste Berg Amerikas.', 'Knapp unter 7.000 m.'],
  ['Geografie', 'Wie hoch ist der Elbrus im Kaukasus?', 5642, 'm', 'Er wird oft als höchster Berg Europas gezählt.', 'Er ist rund 250 m niedriger als der Kilimandscharo (5.895 m).'],
  ['Geografie', 'Wie hoch ist der Fuji in Japan?', 3776, 'm', 'Er ist der höchste Berg Japans und ein Vulkan.', 'Er ist gut 800 m höher als die Zugspitze.'],
  ['Geografie', 'Wie hoch ist der Vesuv bei Neapel?', 1281, 'm', 'Er hat im Jahr 79 Pompeji verschüttet.', 'Weniger als halb so hoch wie die Zugspitze.'],
  ['Geografie', 'Wie tief ist der Baikalsee an seiner tiefsten Stelle?', 1642, 'm', 'Er ist der tiefste See der Erde.', 'Mehr als 1,5 km.'],
  ['Geografie', 'Wie groß ist die Fläche des Bodensees (in km²)?', 536, 'km²', 'Drei Länder teilen sich sein Ufer.', 'Etwas mehr als 500 km².'],
  ['Geografie', 'Wie groß ist die Fläche Bayerns (in km²)?', 70542, 'km²', 'Bayern ist das größte Bundesland.', 'Etwa ein Fünftel der Fläche Deutschlands.'],
  ['Geografie', 'Wie groß ist die Fläche des Bundeslands Bremen (in km², mit Bremerhaven)?', 419, 'km²', 'Bremen ist das kleinste Bundesland.', 'Hamburg ist mit 755 km² fast doppelt so groß.'],
  ['Geografie', 'Wie groß ist die Fläche Österreichs (in km²)?', 83879, 'km²', 'Österreich hat neun Bundesländer.', 'Etwas größer als Bayern (70.542 km²).'],
  ['Geografie', 'Wie groß ist die Fläche der Schweiz (in km²)?', 41285, 'km²', 'Ein großer Teil davon liegt in den Alpen.', 'Etwa halb so groß wie Österreich.'],
  ['Geografie', 'Wie groß ist die Fläche Mallorcas (in km²)?', 3640, 'km²', 'Sie ist die größte Insel der Balearen.', 'Größer als das Saarland (2.570 km²).'],
  ['Geografie', 'Wie groß ist die Fläche der Insel Rügen (in km²)?', 926, 'km²', 'Rügen ist die größte Insel Deutschlands.', 'Etwas größer als Berlin (891 km²).'],
  ['Geografie', 'Wie lang ist der Main?', 527, 'km', 'Er fließt bei Mainz in den Rhein.', 'Etwas kürzer als die Mosel (544 km).'],
  ['Geografie', 'Wie weit ist es von Berlin nach München (Luftlinie, in km)?', 504, 'km', 'Mit dem Auto sind es rund 585 km.', 'Mehr als 500 km.'],
  ['Geografie', 'Wie lang sind die Landgrenzen Deutschlands insgesamt (in km)?', 3876, 'km', 'Deutschland hat neun Nachbarländer.', 'Die längste Grenze ist die zu Österreich (815 km).'],
  ['Geografie', 'Wie breit sind die Victoriafälle (in Metern)?', 1708, 'm', 'Sie liegen zwischen Sambia und Simbabwe.', 'Mehr als anderthalb Kilometer.'],
  ['Geografie', 'Wie groß ist die Fläche Grönlands (in km²)?', 2166086, 'km²', 'Grönland ist die größte Insel der Erde.', 'Rund sechsmal so groß wie Deutschland.'],
  ['Geografie', 'Wie tief ist die Ostsee an ihrer tiefsten Stelle (Landsorttief)?', 459, 'm', 'Die Stelle liegt vor der Küste Schwedens.', 'Im Schnitt ist die Ostsee nur rund 50 m tief.'],
  ['Geografie', 'Wie tief ist die Nordsee an ihrer tiefsten Stelle (Norwegische Rinne)?', 725, 'm', 'Der größte Teil der Nordsee ist flacher als 100 m.', 'Tiefer als die Ostsee (459 m).'],
  ['Geschichte', 'In welchem Jahr wurde die Universität Heidelberg gegründet?', 1386, '', 'Sie ist die älteste Universität im heutigen Deutschland.', 'Im 14. Jahrhundert.'],
  ['Geschichte', 'In welchem Jahr fuhr die erste deutsche Eisenbahn von Nürnberg nach Fürth?', 1835, '', 'Die Lok hieß "Adler".', 'In der ersten Hälfte des 19. Jahrhunderts.'],
  ['Geschichte', 'In welchem Jahr meldete Carl Benz seinen Motorwagen zum Patent an?', 1886, '', 'Er gilt als erstes Automobil.', 'Bertha Benz fuhr damit zwei Jahre später nach Pforzheim.'],
  ['Geschichte', 'In welchem Jahr gelang den Gebrüdern Wright der erste Motorflug?', 1903, '', 'Der Flug dauerte zwölf Sekunden.', 'Zu Beginn des 20. Jahrhunderts.'],
  ['Geschichte', 'In welchem Jahr verunglückte das Luftschiff "Hindenburg" in Lakehurst?', 1937, '', 'Danach war die Zeit der großen Luftschiffe vorbei.', 'Wenige Jahre vor dem Zweiten Weltkrieg.'],
  ['Geschichte', 'In welchem Jahr wurde der Eiffelturm fertiggestellt?', 1889, '', 'Er wurde für eine Weltausstellung gebaut.', 'Genau 100 Jahre nach Beginn der Französischen Revolution.'],
  ['Geschichte', 'In welchem Jahr lief die erste "Tagesschau" im Fernsehen?', 1952, '', 'Sie startete am zweiten Weihnachtstag.', 'Wenige Jahre nach Gründung der Bundesrepublik.'],
  ['Geschichte', 'In welchem Jahr startete in Deutschland das Farbfernsehen?', 1967, '', 'Willy Brandt gab auf der Funkausstellung den Startschuss.', 'In den späten 1960ern.'],
  ['Geschichte', 'In welchem Jahr wurde die Magna Carta in England besiegelt?', 1215, '', 'Sie schränkte die Macht des Königs ein.', 'Im 13. Jahrhundert.'],
  ['Geschichte', 'In welchem Jahr erschien der erste Duden?', 1880, '', 'Konrad Duden legte damit die Rechtschreibung fest.', 'Im selben Jahr wurde der Kölner Dom fertig.'],
  ['Geschichte', 'In welchem Jahr fand das erste Oktoberfest statt?', 1810, '', 'Anlass war eine königliche Hochzeit.', 'Zu Beginn des 19. Jahrhunderts.'],
  ['Geschichte', 'In welchem Jahr wurden die ersten Nobelpreise verliehen?', 1901, '', 'Alfred Nobel war fünf Jahre zuvor gestorben.', 'Zu Beginn des 20. Jahrhunderts.'],
  ['Geschichte', 'In welchem Jahr wurde IKEA gegründet?', 1943, '', 'Der Gründer war damals 17 Jahre alt.', 'Während des Zweiten Weltkriegs.'],
  ['Geschichte', 'In welchem Jahr wurde die Firma LEGO gegründet?', 1932, '', 'Anfangs stellte sie Holzspielzeug her.', 'Der Klemmbaustein kam erst 1958.'],
  ['Geschichte', 'In welchem Jahr kam das Videospiel "Pong" heraus?', 1972, '', 'Es stammt von Atari.', 'Anfang der 1970er.'],
  ['Geschichte', 'In welchem Jahr wurde Berlin erstmals urkundlich erwähnt?', 1237, '', 'Erwähnt wurde damals Cölln, die Schwesterstadt.', 'Im 13. Jahrhundert.'],
  ['Geschichte', 'In welchem Jahr wurde München erstmals urkundlich erwähnt?', 1158, '', 'Heinrich der Löwe gilt als Gründer.', 'Im 12. Jahrhundert.'],
  ['Geschichte', 'In welchem Jahr zerstörte der Große Brand einen Großteil der Hamburger Altstadt?', 1842, '', 'Das Feuer wütete vier Tage lang.', 'In der ersten Hälfte des 19. Jahrhunderts.'],
  ['Geschichte', 'In welchem Jahr startete die Raumsonde Voyager 1?', 1977, '', 'Sie ist heute das am weitesten entfernte Objekt von Menschenhand.', 'In den späten 1970ern.'],
  ['Geschichte', 'In welchem Jahr wurde das Weltraumteleskop Hubble ins All gebracht?', 1990, '', 'Ein Spaceshuttle brachte es in die Umlaufbahn.', 'Im Jahr der deutschen Einheit.'],
  ['Geschichte', 'In welchem Jahr wurde die Bundeswehr gegründet?', 1955, '', 'Im selben Jahr trat die Bundesrepublik der NATO bei.', 'Zehn Jahre nach Kriegsende.'],
  ['Geschichte', 'In welchem Jahr startete die Fernsehshow "Wetten, dass..?" im ZDF?', 1981, '', 'Der erste Moderator war Frank Elstner.', 'Anfang der 1980er.'],
  ['Geschichte', 'In welchem Jahr lief die erste "Sendung mit der Maus"?', 1971, '', 'Damals hieß sie noch "Lach- und Sachgeschichten".', 'Anfang der 1970er.'],
  ['Geschichte', 'In welchem Jahr erhielt Alexander Graham Bell das Patent auf das Telefon?', 1876, '', 'Philipp Reis hatte schon Jahre zuvor ein Telefon vorgeführt.', 'Im letzten Viertel des 19. Jahrhunderts.'],
  ['Geschichte', 'In welchem Jahr fuhr in Berlin-Lichterfelde die erste elektrische Straßenbahn der Welt?', 1881, '', 'Gebaut hat sie Siemens & Halske.', 'Im letzten Viertel des 19. Jahrhunderts.'],
  ['Geschichte', 'In welchem Jahr führte Ford das Fließband in der Autoproduktion ein?', 1913, '', 'Gebaut wurde das Modell T.', 'Kurz vor dem Ersten Weltkrieg.'],
  ['Geschichte', 'In welchem Jahr ließ Alfred Nobel das Dynamit patentieren?', 1867, '', 'Er wurde damit reich.', 'In der zweiten Hälfte des 19. Jahrhunderts.'],
  ['Geschichte', 'In welchem Jahr entdeckte Wilhelm Conrad Röntgen die Röntgenstrahlen?', 1895, '', 'Er bekam dafür den allerersten Physik-Nobelpreis.', 'Kurz vor 1900.'],
  ['Geschichte', 'In welchem Jahr entdeckte Alexander Fleming das Penicillin?', 1928, '', 'Es war eine zufällige Entdeckung in einer Petrischale.', 'Zwischen den beiden Weltkriegen.'],
  ['Geschichte', 'In welchem Jahr wurde die erste SMS verschickt?', 1992, '', 'Der Text lautete "Merry Christmas".', 'Anfang der 1990er.'],
  ['Geschichte', 'In welchem Jahr ging die deutschsprachige Wikipedia online?', 2001, '', 'Die englische Wikipedia startete im selben Jahr, wenige Wochen früher.', 'Kurz nach der Jahrtausendwende.'],
  ['Geschichte', 'In welchem Jahr wurde das erste YouTube-Video hochgeladen?', 2005, '', 'Es zeigt einen Besuch im Zoo.', 'Mitte der 2000er.'],
  ['Geschichte', 'In welchem Jahr flog Juri Gagarin als erster Mensch ins All?', 1961, '', 'Im selben Jahr wurde die Berliner Mauer gebaut.', 'Anfang der 1960er.'],
  ['Geschichte', 'In welchem Jahr wurde der Zwergplanet Pluto entdeckt?', 1930, '', 'Seit 2006 gilt er nicht mehr als Planet.', 'Zwischen den beiden Weltkriegen.'],
  ['Geschichte', 'In welchem Jahr wurde die erste Tour de France gefahren?', 1903, '', 'Damals gab es sechs Etappen.', 'Zu Beginn des 20. Jahrhunderts.'],
  ['Geschichte', 'In welchem Jahr gewann ABBA mit "Waterloo" den Eurovision Song Contest?', 1974, '', 'Der Wettbewerb fand in Brighton statt.', 'Mitte der 1970er.'],
  ['Geschichte', 'In welchem Jahr wurde Elvis Presley geboren?', 1935, '', 'Er starb mit 42 Jahren.', 'Mitte der 1930er.'],
  ['Geschichte', 'In welchem Jahr erschien die erste Single der Beatles, "Love Me Do"?', 1962, '', 'Im Jahr darauf begann die "Beatlemania".', 'Anfang der 1960er.'],
  ['Natur', 'Wie schnell war der schnellste gemessene Sturzflug eines Wanderfalken (km/h)?', 389, 'km/h', 'Er ist das schnellste Tier der Welt.', 'Mehr als 300 km/h.'],
  ['Natur', 'Wie viele Beine hat der Tausendfüßer mit den meisten Beinen (Rekord)?', 1306, '', 'Die Art wurde 2021 in Australien in einem Bohrloch entdeckt.', 'Mehr als 1.000.'],
  ['Natur', 'Wie tief tauchte ein Cuvier-Schnabelwal beim Rekord-Tauchgang (in Metern)?', 2992, 'm', 'Es ist der tiefste gemessene Tauchgang eines Säugetiers.', 'Knapp 3 km.'],
  ['Natur', 'Wie viel Holz hat der Mammutbaum "General Sherman" (Stammvolumen in m³)?', 1487, 'm³', 'Er gilt als größter lebender Baum der Erde.', 'Mehr als 1.000 m³.'],
  ['Weltraum', 'Wie groß ist der mittlere Durchmesser der Erde (in km)?', 12742, 'km', 'Am Äquator ist sie etwas dicker als von Pol zu Pol.', 'Etwas mehr als 12.000 km.'],
  ['Weltraum', 'Wie groß ist der Durchmesser des Mondes (in km)?', 3474, 'km', 'Er ist der fünftgrößte Mond im Sonnensystem.', 'Etwa ein Viertel des Erddurchmessers.'],
  ['Weltraum', 'Wie weit ist die Erde im Mittel von der Sonne entfernt (in km)?', 149597871, 'km', 'Diese Strecke heißt Astronomische Einheit.', 'Das Sonnenlicht braucht dafür gut 8 Minuten.'],
  ['Weltraum', 'Wie heiß ist es auf der Oberfläche der Venus (in °C, im Mittel)?', 464, '°C', 'Sie ist heißer als der Merkur, obwohl sie weiter von der Sonne weg ist.', 'Heiß genug, um Blei zu schmelzen (327 °C).'],
  ['Weltraum', 'Wie viele Erdtage braucht Jupiter für eine Runde um die Sonne?', 4333, 'Tage', 'Jupiter ist der größte Planet.', 'Knapp zwölf Jahre.'],
  ['Weltraum', 'Wie groß ist der Durchmesser des Mars (in km)?', 6779, 'km', 'Er ist der zweitkleinste Planet.', 'Etwa halb so groß wie die Erde.'],
  ['Wissenschaft', 'Bei wie viel Grad Celsius schmilzt Gold?', 1064, '°C', 'Gold ist leichter zu schmelzen als Eisen (1.538 °C).', 'Etwas über 1.000 °C.'],
  ['Wissenschaft', 'Bei wie viel Grad Celsius schmilzt Wolfram?', 3422, '°C', 'Es hat den höchsten Schmelzpunkt aller Metalle.', 'Früher bestanden die Glühfäden in Glühbirnen daraus.'],
  ['Wissenschaft', 'Bei wie viel Grad Celsius schmilzt Kupfer?', 1085, '°C', 'Kupfer ist nach Silber der beste elektrische Leiter.', 'Etwas heißer als bei Gold (1.064 °C).'],
  ['Wissenschaft', 'Bei wie viel Grad Celsius schmilzt Aluminium?', 660, '°C', 'Aluminium ist ein Leichtmetall.', 'Weniger als die Hälfte von Eisen (1.538 °C).'],
  ['Wissenschaft', 'Bei wie viel Grad Celsius schmilzt Blei?', 327, '°C', 'Früher goss man daran an Silvester Figuren.', 'Mehr als 300 °C.'],
  ['Wissenschaft', 'Wie viele Primzahlen gibt es unter 10.000?', 1229, '', 'Unter 1.000 sind es 168.', 'Mehr als 1.000.'],
  ['Technik', 'Wie hoch ist das Empire State Building mit Antenne?', 443, 'm', 'Bis zur Dachkante sind es 381 m.', 'Mehr als 400 m.'],
  ['Technik', 'Wie hoch ist der Shanghai Tower?', 632, 'm', 'Er ist das höchste Gebäude Chinas.', 'Fast 200 m niedriger als der Burj Khalifa (828 m).'],
  ['Technik', 'Wie hoch ist der CN Tower in Toronto?', 553, 'm', 'Er war jahrzehntelang das höchste freistehende Bauwerk der Welt.', 'Höher als der Berliner Fernsehturm (368 m).'],
  ['Technik', 'Wie hoch sind die Petronas Towers in Kuala Lumpur?', 452, 'm', 'Bis 2004 waren sie die höchsten Gebäude der Welt.', 'Etwas höher als das Empire State Building mit Antenne (443 m).'],
  ['Technik', 'Wie hoch ist der Tokyo Skytree?', 634, 'm', 'Er ist der höchste Fernsehturm der Welt.', 'Etwas höher als der Shanghai Tower (632 m).'],
  ['Technik', 'Wie hoch ist der Stuttgarter Fernsehturm?', 217, 'm', 'Er war der erste Fernsehturm aus Stahlbeton.', 'Gut 150 m niedriger als der Berliner Fernsehturm.'],
  ['Technik', 'Wie lang ist die Öresundbrücke zwischen Dänemark und Schweden (in Metern)?', 7845, 'm', 'Danach geht es durch einen Tunnel weiter nach Kopenhagen.', 'Knapp 8 km.'],
  ['Technik', 'Wie lang ist der Eurotunnel unter dem Ärmelkanal (in Metern)?', 50450, 'm', 'Rund 38 km davon liegen unter dem Meer.', 'Etwas kürzer als der Gotthard-Basistunnel (57 km).'],
  ['Technik', 'Wie lang ist die Brooklyn Bridge in New York (Gesamtlänge in Metern)?', 1834, 'm', 'Sie wurde 1883 eröffnet.', 'Kürzer als die Golden Gate Bridge (2.737 m).'],
  ['Technik', 'Wie hoch ist das Viadukt von Millau in Frankreich (bis zur Spitze des höchsten Pylons)?', 343, 'm', 'Es ist die höchste Brücke Europas.', 'Etwas höher als der Eiffelturm (330 m).'],
  ['Technik', 'Wie lang ist die Transsibirische Eisenbahn von Moskau nach Wladiwostok (in km)?', 9288, 'km', 'Die Fahrt dauert rund eine Woche.', 'Mehr als 9.000 km.'],
  ['Technik', 'Wie lang ist die Hauptspannweite der Golden Gate Bridge (in Metern)?', 1280, 'm', 'Die Brücke ist insgesamt 2.737 m lang.', 'Mehr als einen Kilometer.'],
  ['Technik', 'Wie hoch ist der Hoover Dam in den USA?', 221, 'm', 'Er staut den Colorado River zum Lake Mead.', 'Mehr als 200 m.'],
  ['Technik', 'Wie viele Stufen führen im Eiffelturm bis zur zweiten Etage?', 674, 'Stufen', 'Danach geht es nur mit dem Aufzug weiter.', 'Mehr als 600.'],
  ['Technik', 'Wie viel wiegt ein Airbus A380 beim Start höchstens (in Tonnen)?', 575, 't', 'Er ist das größte Passagierflugzeug der Welt.', 'Mehr als eine halbe Million Kilogramm.'],
  ['Technik', 'Wie viel wiegt der Eiffelturm insgesamt (in Tonnen)?', 10100, 't', 'Allein die Metallkonstruktion wiegt rund 7.300 t.', 'Mehr als 10.000 t.'],
  ['Technik', 'Wie viele Sitzplätze hat ein ICE 4 (13-teiliger Zug)?', 918, '', 'Er ist der längste ICE der Deutschen Bahn.', 'Mehr als 900.'],
  ['Sport', 'Wie weit ist der Weltrekord im Speerwurf der Männer (in cm)?', 9848, 'cm', 'Jan Železný hält ihn seit 1996.', 'Knapp unter 100 m.'],
  ['Sport', 'Wie viele Sekunden brauchte Kelvin Kiptum beim Marathon-Weltrekord 2023?', 7235, 's', 'Er lief in Chicago.', 'Knapp über zwei Stunden.'],
  ['Sport', 'Wie schnell war der schnellste gemessene Tennis-Aufschlag (km/h)?', 263, 'km/h', 'Geschlagen hat ihn der Australier Sam Groth.', 'Mehr als 250 km/h.'],
  ['Sport', 'Wie viele Zuschauer passen in den Signal Iduna Park in Dortmund (Bundesliga)?', 81365, '', 'Es ist das größte Fußballstadion Deutschlands.', 'Mehr als 80.000.'],
  ['Sport', 'Wie viele Bundesligaspiele bestritt Rekordspieler Karl-Heinz Körbel?', 602, '', 'Er spielte nur für Eintracht Frankfurt.', 'Mehr als 600.'],
  ['Sport', 'Wie lang ist die Nordschleife des Nürburgrings (in Metern)?', 20832, 'm', 'Jackie Stewart nannte sie "Grüne Hölle".', 'Mehr als 20 km.'],
  ['Sport', 'Wie viele Minuten dauerte das längste Tennismatch der Geschichte (Isner gegen Mahut, Wimbledon 2010)?', 665, 'min', 'Es ging über drei Tage.', 'Mehr als elf Stunden.'],
  ['Kultur', 'Welche Nummer hat Mozarts Requiem im Köchelverzeichnis?', 626, '', 'Es ist sein letztes Werk, er starb darüber.', 'Mehr als 600.'],
  ['Kultur', 'Wie lang ist die Kinofassung von "Der Herr der Ringe: Die Rückkehr des Königs" (Minuten)?', 201, 'min', 'Die erweiterte Fassung ist rund eine Stunde länger.', 'Mehr als drei Stunden.'],
  ['Kultur', 'Wie viele Kapitel hat die Bibel (evangelischer Kanon, Altes und Neues Testament)?', 1189, '', 'Das Buch der Psalmen allein hat 150.', 'Mehr als 1.000.'],
  ['Kultur', 'Wie groß ist Michelangelos David (in cm, ohne Sockel)?', 517, 'cm', 'Er steht in Florenz.', 'Mehr als fünf Meter.'],
  ['Kultur', 'Wie viele Folgen hat die "Lindenstraße"?', 1758, '', 'Die Serie lief von 1985 bis 2020.', 'Mehr als 1.500.'],
  ['Kultur', 'Wie viele Sitzplätze hat das Bayreuther Festspielhaus?', 1974, '', 'Dort werden nur Opern von Richard Wagner gespielt.', 'Knapp 2.000.'],
  ['Alltag', 'Welche Nummer hat der letzte Paragraf des Bürgerlichen Gesetzbuchs (BGB)?', 2385, '§', 'Er gehört zum Erbrecht.', 'Mehr als 2.000.'],
  ['Alltag', 'Welche Nummer hat der letzte Paragraf des Strafgesetzbuchs (StGB)?', 358, '§', 'Das StGB ist deutlich kürzer als das BGB.', 'Mehr als 300.'],
  ['Alltag', 'Wie schwer ist ein Liter Vollmilch (in Gramm)?', 1030, 'g', 'Milch ist etwas dichter als Wasser.', 'Etwas mehr als ein Kilogramm.'],
  ['Alltag', 'Wie viele Kalorien haben 100 g Butter?', 741, 'kcal', 'Butter besteht zu über 80 % aus Fett.', 'Mehr als 700.'],
  ['Alltag', 'Wie viele Kalorien haben 100 g Nutella?', 539, 'kcal', 'Mehr als die Hälfte davon ist Zucker.', 'Mehr als 500.'],
  ['Alltag', 'Wie groß ist ein DIN-A4-Blatt (in cm², auf ganze cm² gerundet)?', 624, 'cm²', 'Es misst 21 × 29,7 cm.', 'Rechnen ist erlaubt.'],
];

/** Kurzer, fester Schlüssel aus dem Fragetext */
function textId(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return `k${h.toString(36)}`;
}

export const QP_CATALOG: QpQuestion[] = ROWS.map(([category, text, answer, unit, h1, h2]) => ({
  id: textId(text),
  text,
  answer,
  unit,
  category,
  hints: [h1, h2],
}));

/** Eigene Frage prüfen und vereinheitlichen (Gastgeber trägt sie in der Lobby ein) */
export function normalizeCustom(raw: unknown, index: number): QpQuestion | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<QpQuestion> & { hints?: unknown };
  const text = typeof r.text === 'string' ? r.text.trim().slice(0, 300) : '';
  const answer = typeof r.answer === 'number' && Number.isFinite(r.answer) ? r.answer : NaN;
  const hints = Array.isArray(r.hints) ? r.hints.map((h) => (typeof h === 'string' ? h.trim().slice(0, 200) : '')) : [];
  if (!text || Number.isNaN(answer)) return null;
  return {
    id: `c${index + 1}`,
    text,
    answer,
    unit: typeof r.unit === 'string' ? r.unit.trim().slice(0, 20) : '',
    category: 'Eigene Frage',
    hints: [hints[0] || 'Kein Hinweis.', hints[1] || 'Kein weiterer Hinweis.'],
  };
}
