import { describe, expect, it } from 'vitest';
import { ImpossibleDrawError, isSingleCycle, targetsFromChain } from '../src/lib/chain';
import { drawWithRules, NO_RULES, rulesKey } from '../src/lib/rules';
import type { Participant } from '../src/lib/types';

const person = (id: string, klas = ''): Participant => ({ id, name: id.toUpperCase(), klas, email: '' });

describe('uitsluitingen', () => {
  it('respecteert uitgesloten paren in beide richtingen', () => {
    const people = 'abcdefgh'.split('').map((id) => person(id));
    const exclusions: [string, string][] = [
      ['a', 'b'],
      ['c', 'd'],
      ['e', 'f'],
      ['a', 'c'],
    ];
    for (let run = 0; run < 300; run++) {
      const t = targetsFromChain(drawWithRules(people, { exclusions, avoidSameKlas: false }));
      expect(isSingleCycle(t)).toBe(true);
      for (const [x, y] of exclusions) {
        expect(t.get(x)).not.toBe(y);
        expect(t.get(y)).not.toBe(x);
      }
    }
  });

  it('100 leerlingen in 4 klassen: nooit iemand uit de eigen klas', () => {
    const people = Array.from({ length: 100 }, (_, i) => person(`p${i}`, ['5A', '5B', '6A', '6B'][i % 4]));
    const klas = new Map(people.map((p) => [p.id, p.klas]));
    for (let run = 0; run < 20; run++) {
      const t = targetsFromChain(drawWithRules(people, { exclusions: [], avoidSameKlas: true }));
      expect(isSingleCycle(t)).toBe(true);
      for (const [g, target] of t) expect(klas.get(g)).not.toBe(klas.get(target));
    }
  });

  it('klas met meer dan de helft van de deelnemers: duidelijke uitleg', () => {
    const people = [person('a', '5A'), person('b', '5A'), person('c', '5A'), person('d', '5B')];
    expect(() => drawWithRules(people, { exclusions: [], avoidSameKlas: true })).toThrow(/Klas 5A heeft 3 van de 4/);
  });

  it('iemand die niemand mag trekken: duidelijke uitleg', () => {
    const people = ['a', 'b', 'c'].map((id) => person(id));
    expect(() =>
      drawWithRules(people, { exclusions: [['a', 'b'], ['a', 'c']], avoidSameKlas: false }),
    ).toThrow(/A mag door de regels niemand trekken/);
  });

  it('onmogelijke combinatie: ImpossibleDrawError', () => {
    // Met 3 personen bevat elke lus a→b of b→a.
    const people = ['a', 'b', 'c'].map((id) => person(id));
    expect(() => drawWithRules(people, { exclusions: [['a', 'b']], avoidSameKlas: false })).toThrow(ImpossibleDrawError);
  });

  it('negeert uitsluitingen van verwijderde deelnemers', () => {
    const people = ['a', 'b', 'c'].map((id) => person(id));
    expect(isSingleCycle(targetsFromChain(drawWithRules(people, { exclusions: [['a', 'x']], avoidSameKlas: false })))).toBe(true);
  });

  it('rulesKey verandert enkel als de regels echt veranderen', () => {
    const people = [person('a', '5A'), person('b', '5B')];
    expect(rulesKey(NO_RULES, people)).toBe(rulesKey({ exclusions: [['a', 'x']], avoidSameKlas: false }, people));
    expect(rulesKey({ exclusions: [['a', 'b']], avoidSameKlas: false }, people)).toBe(
      rulesKey({ exclusions: [['b', 'a']], avoidSameKlas: false }, people),
    );
    expect(rulesKey(NO_RULES, people)).not.toBe(rulesKey({ exclusions: [['a', 'b']], avoidSameKlas: false }, people));
  });
});
