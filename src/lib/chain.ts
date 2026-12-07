import { randomInt, shuffle, type RandomInt } from './random';

/** Mag `giver` `target` NIET trekken? */
export type Forbidden = (giver: string, target: string) => boolean;

/** De regels maken een trekking onmogelijk (of te moeilijk om te vinden). */
export class ImpossibleDrawError extends Error {}

/**
 * Maakt één gesloten lus met alle deelnemers.
 * Resultaat: de volgorde van de lus; order[i] heeft order[i + 1] als doelwit,
 * en de laatste heeft de eerste.
 *
 * Zonder regels is elke lus even waarschijnlijk. Met regels (`forbidden`) zoeken we een lus
 * die ze allemaal respecteert: eerst door willekeurig te schudden, daarna met een slimmere
 * zoektocht. Lukt dat niet, dan volgt een ImpossibleDrawError.
 */
export function createChain(ids: readonly string[], rand: RandomInt = randomInt, forbidden?: Forbidden): string[] {
  if (new Set(ids).size !== ids.length) {
    throw new Error('Elke deelnemer moet een unieke id hebben.');
  }
  if (ids.length < 2) {
    throw new Error('Je hebt minstens 2 deelnemers nodig.');
  }
  if (!forbidden) return shuffle(ids, rand);

  const ok = (order: readonly string[]) => order.every((id, i) => !forbidden(id, order[(i + 1) % order.length]));
  for (let attempt = 0; attempt < 300; attempt++) {
    const order = shuffle(ids, rand);
    if (ok(order)) return order;
  }
  const found = searchChain(ids, rand, forbidden);
  if (found) return found;
  throw new ImpossibleDrawError('Met deze regels vond ik geen trekking. Schrap een paar uitsluitingen en probeer opnieuw.');
}

/**
 * Zoekt een lus met terugkeren (backtracking). Bij elke stap eerst de kandidaten die zelf het
 * minst verder kunnen (de regel van Warnsdorff), in willekeurige volgorde bij gelijkstand.
 * Begrensd in aantal stappen, met enkele herstarts vanuit een ander beginpunt.
 */
function searchChain(ids: readonly string[], rand: RandomInt, forbidden: Forbidden): string[] | null {
  const n = ids.length;
  const allowed = new Map(ids.map((a) => [a, ids.filter((b) => b !== a && !forbidden(a, b))]));
  const LIMIT = 200_000;

  for (let restart = 0; restart < 20; restart++) {
    const start = ids[rand(n)];
    const path = [start];
    const visited = new Set(path);
    let steps = 0;

    const dfs = (node: string): boolean => {
      if (path.length === n) return !forbidden(node, start);
      const free = (v: string) => allowed.get(v)!.filter((w) => !visited.has(w)).length;
      const candidates = shuffle(allowed.get(node)!.filter((v) => !visited.has(v)), rand)
        .map((v) => ({ v, score: free(v) }))
        .sort((a, b) => a.score - b.score);
      for (const { v } of candidates) {
        if (++steps > LIMIT) return false;
        path.push(v);
        visited.add(v);
        if (dfs(v)) return true;
        path.pop();
        visited.delete(v);
      }
      return false;
    };

    if (dfs(start)) return path;
  }
  return null;
}

/** Zet de volgorde van de lus om naar "speler → doelwit". */
export function targetsFromChain(order: readonly string[]): Map<string, string> {
  const targets = new Map<string, string>();
  order.forEach((id, i) => targets.set(id, order[(i + 1) % order.length]));
  return targets;
}

/** Controle: iedereen één keer speler en één keer doelwit, niemand zichzelf, één lus. */
export function isSingleCycle(targets: ReadonlyMap<string, string>): boolean {
  const n = targets.size;
  if (n < 2) return false;
  if (new Set(targets.values()).size !== n) return false;
  for (const [giver, target] of targets) {
    if (giver === target || !targets.has(target)) return false;
  }
  const start = targets.keys().next().value as string;
  let current = start;
  for (let steps = 1; steps <= n; steps++) {
    current = targets.get(current)!;
    if (current === start) return steps === n;
  }
  return false;
}
