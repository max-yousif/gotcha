import { createChain, ImpossibleDrawError, type Forbidden } from './chain';
import { randomInt, type RandomInt } from './random';
import type { DrawRules, Participant } from './types';

export const NO_RULES: DrawRules = { exclusions: [], avoidSameKlas: false };

/** Enkel de uitsluitingen tussen deelnemers die nog bestaan, zonder dubbels. */
export function activeExclusions(rules: DrawRules, participants: readonly Participant[]): [string, string][] {
  const ids = new Set(participants.map((p) => p.id));
  const seen = new Set<string>();
  return rules.exclusions.filter(([a, b]) => {
    const key = [a, b].sort().join('|');
    if (a === b || !ids.has(a) || !ids.has(b) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const klasOf = (p: Participant) => p.klas.trim().toLocaleLowerCase('nl');

/** Kort overzicht van de regels; verandert het, dan hoort de trekking er niet meer bij. */
export function rulesKey(rules: DrawRules, participants: readonly Participant[]): string {
  const pairs = activeExclusions(rules, participants)
    .map((pair) => [...pair].sort().join('|'))
    .sort();
  const klassen = rules.avoidSameKlas ? participants.map((p) => `${p.id}:${klasOf(p)}`).sort() : [];
  return JSON.stringify({ pairs, sameKlas: rules.avoidSameKlas, klassen });
}

/** Trekt de lootjes volgens de regels. Gooit ImpossibleDrawError met een begrijpelijke uitleg. */
export function drawWithRules(participants: readonly Participant[], rules: DrawRules, rand: RandomInt = randomInt): string[] {
  const ids = participants.map((p) => p.id);
  const byId = new Map(participants.map((p) => [p.id, p]));
  const excluded = new Set(activeExclusions(rules, participants).flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  const sameKlas = (a: string, b: string) => {
    const ka = klasOf(byId.get(a)!);
    return rules.avoidSameKlas && ka !== '' && ka === klasOf(byId.get(b)!);
  };
  const forbidden: Forbidden = (a, b) => excluded.has(`${a}|${b}`) || sameKlas(a, b);

  if (excluded.size === 0 && !rules.avoidSameKlas) return createChain(ids, rand);

  // Duidelijke uitleg voor de meest voorkomende onmogelijke gevallen.
  if (rules.avoidSameKlas) {
    const counts = new Map<string, number>();
    participants.forEach((p) => klasOf(p) && counts.set(klasOf(p), (counts.get(klasOf(p)) ?? 0) + 1));
    for (const [klas, count] of counts) {
      if (count > participants.length / 2) {
        const label = participants.find((p) => klasOf(p) === klas)!.klas;
        throw new ImpossibleDrawError(
          `Klas ${label} heeft ${count} van de ${participants.length} deelnemers, meer dan de helft. Dan moet iemand iemand uit zijn eigen klas trekken. Zet "niet uit dezelfde klas" uit of voeg deelnemers uit andere klassen toe.`,
        );
      }
    }
  }
  for (const p of participants) {
    if (ids.every((t) => t === p.id || forbidden(p.id, t))) {
      throw new ImpossibleDrawError(`${p.name} mag door de regels niemand trekken. Schrap een uitsluiting voor ${p.name}.`);
    }
  }
  return createChain(ids, rand, forbidden);
}
