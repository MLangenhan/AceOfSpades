import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../src/kingscup/content/categories';
import { NEVER_HAVE_I_EVER } from '../src/kingscup/content/neverHaveIEver';
import { RHYMES } from '../src/kingscup/content/rhymes';
import { SONGS } from '../src/kingscup/content/songs';
import { TRIVIA } from '../src/kingscup/content/trivia';
import { DARE, TRUTH } from '../src/kingscup/content/truthOrDare';

const norm = (s: string) => s.trim().toLocaleLowerCase('de');
const noDupes = (list: string[]) => expect(new Set(list.map(norm)).size).toBe(list.length);
const filled = (list: string[]) => list.forEach((s) => expect(s.trim().length, s).toBeGreaterThan(0));

describe('Inhalte', () => {
  it('Trivia: mindestens 150, eindeutig, kurze Antworten', () => {
    expect(TRIVIA.length).toBeGreaterThanOrEqual(150);
    noDupes(TRIVIA.map((t) => t.q));
    filled(TRIVIA.map((t) => t.a));
    for (const t of TRIVIA) {
      expect(t.q.endsWith('?'), t.q).toBe(true);
      expect(t.q.length, t.q).toBeLessThanOrEqual(110);
      // max. 6 Wörter, Erklärung in Klammern zählt nicht
      expect(t.a.replace(/\(.*\)/g, '').trim().split(/\s+/).length, t.a).toBeLessThanOrEqual(6);
    }
  });
  it('Ich hab noch nie: mindestens 80', () => {
    expect(NEVER_HAVE_I_EVER.length).toBeGreaterThanOrEqual(80);
    noDupes(NEVER_HAVE_I_EVER);
    for (const s of NEVER_HAVE_I_EVER) {
      expect(s.startsWith('Ich hab noch nie '), s).toBe(true);
      expect(s.length).toBeLessThanOrEqual(110);
    }
  });
  it('Kategorien und Reimwörter: je mindestens 60', () => {
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(60);
    expect(RHYMES.length).toBeGreaterThanOrEqual(60);
    noDupes(CATEGORIES);
    noDupes(RHYMES);
    filled([...CATEGORIES, ...RHYMES]);
    for (const w of RHYMES) expect(w.length).toBeLessThanOrEqual(16);
    for (const c of CATEGORIES) expect(c.length).toBeLessThanOrEqual(40);
  });
  it('Lieder: mindestens 40, nur Titel und Interpret', () => {
    expect(SONGS.length).toBeGreaterThanOrEqual(40);
    noDupes(SONGS.map((s) => `${s.title}|${s.artist}`));
    for (const s of SONGS) {
      expect(Object.keys(s).sort()).toEqual(['artist', 'title']);
      filled([s.title, s.artist]);
      expect(s.title.length).toBeLessThanOrEqual(40);
    }
  });
  it('Truth or Dare: je mindestens 40', () => {
    expect(TRUTH.length).toBeGreaterThanOrEqual(40);
    expect(DARE.length).toBeGreaterThanOrEqual(40);
    noDupes(TRUTH);
    noDupes(DARE);
    for (const t of [...TRUTH, ...DARE]) expect(t.length).toBeLessThanOrEqual(130);
  });
});
