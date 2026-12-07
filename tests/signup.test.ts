import { describe, expect, it } from 'vitest';
import { makeSignupLink, mergeSignups, readSignupLink, SIGNUP_PREFIX, type Signup } from '../src/lib/signup';
import type { Participant } from '../src/lib/types';

const script = 'https://script.google.com/macros/s/AKfycbx_abc-123/exec';

describe('inschrijflink', () => {
  it('heen en terug, zonder en met verlanglijstje', () => {
    const base = 'https://max-yousif.github.io/gotcha/';
    for (const data of [
      { s: script, l: 'lijst12345678', e: 'Secret Santa', th: 'santa' as const },
      { s: script, l: 'lijst12345678', e: 'Secret Santa', th: 'santa' as const, w: 1 as const },
    ]) {
      const link = makeSignupLink(base, data);
      expect(link.startsWith(base + SIGNUP_PREFIX)).toBe(true);
      expect(readSignupLink(link.slice((base + SIGNUP_PREFIX).length))).toEqual(data);
    }
  });

  it('weigert links naar iets anders dan een Google-script', () => {
    const token = makeSignupLink('', { s: 'https://kwaad.example/verzamel', l: 'lijst12345678', e: 'x', th: 'santa' }).slice(SIGNUP_PREFIX.length);
    expect(readSignupLink(token)).toBeNull();
    expect(readSignupLink('onzin')).toBeNull();
  });
});

describe('mergeSignups', () => {
  const s = (id: string, name: string, wish = ''): Signup => ({ id, name, email: `${name.toLowerCase()}@x.be`, wish, at: '' });

  it('voegt nieuwe toe, werkt bekende bij en laat verwijderde weg', () => {
    const existing: Participant[] = [
      { id: 'p1', name: 'Anna', klas: '', email: 'anna@x.be', signupId: 'a' },
      { id: 'p2', name: 'Zelf getypt', klas: '', email: '' },
    ];
    const r = mergeSignups(existing, [s('a', 'Anna', 'Een boek'), s('b', 'Bert'), s('c', 'Charlotte')], ['a', 'c']);
    expect(r.added).toBe(1); // Bert; Charlotte werd eerder verwijderd
    expect(r.updated).toBe(1); // Anna kreeg een verlanglijstje
    expect(r.participants.map((p) => p.name)).toEqual(['Anna', 'Zelf getypt', 'Bert']);
    expect(r.participants[0].wish).toBe('Een boek');
    expect(r.participants[2]).toMatchObject({ email: 'bert@x.be', signupId: 'b' });
    expect(r.participants[2].wish).toBeUndefined();
    expect(r.seen).toEqual(expect.arrayContaining(['a', 'b', 'c']));
  });

  it('nog eens ophalen verandert niets', () => {
    const first = mergeSignups([], [s('a', 'Anna'), s('b', 'Bert')], []);
    const again = mergeSignups(first.participants, [s('a', 'Anna'), s('b', 'Bert')], first.seen);
    expect(again.added + again.updated).toBe(0);
    expect(again.participants).toEqual(first.participants);
  });
});
