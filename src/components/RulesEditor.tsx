import { useState } from 'react';
import { compareByKlasAndName, displayName } from '../lib/participants';
import { activeExclusions } from '../lib/rules';
import type { DrawRules, Participant } from '../lib/types';
import { Button, inputClass, More } from './ui';

interface Props {
  participants: Participant[];
  rules: DrawRules;
  onChange: (r: DrawRules) => void;
}

/** Wie wie niet mag trekken: koppels, broers en zussen, dezelfde klas. */
export default function RulesEditor({ participants, rules, onChange }: Props) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const sorted = [...participants].sort(compareByKlasAndName);
  const byId = new Map(participants.map((p) => [p.id, p]));
  const pairs = activeExclusions(rules, participants);
  const hasKlas = participants.some((p) => p.klas.trim());
  const count = pairs.length + (rules.avoidSameKlas && hasKlas ? 1 : 0);

  const add = () => {
    if (!a || !b || a === b) return;
    onChange({ ...rules, exclusions: [...pairs, [a, b]] });
    setA('');
    setB('');
  };

  const select = (value: string, set: (v: string) => void, label: string, other: string) => (
    <select className={`${inputClass} sm:max-w-56`} value={value} onChange={(e) => set(e.target.value)} aria-label={label}>
      <option value="">Kies iemand</option>
      {sorted
        .filter((p) => p.id !== other)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {displayName(p)}
          </option>
        ))}
    </select>
  );

  return (
    <More label={`Wie mag wie niet trekken?${count ? ` (${count})` : ''}`} open={count > 0}>
      <p className="text-sm text-slate-600">Handig voor koppels, broers en zussen, of wie elkaar vorig jaar had.</p>

      {hasKlas && (
        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--accent)]"
            checked={rules.avoidSameKlas}
            onChange={(e) => onChange({ ...rules, avoidSameKlas: e.target.checked })}
          />
          Niemand trekt iemand uit zijn eigen klas
        </label>
      )}

      {pairs.length > 0 && (
        <ul className="space-y-1">
          {pairs.map(([x, y]) => (
            <li key={`${x}|${y}`} className="flex items-center gap-2 text-sm">
              <span>
                {byId.get(x)!.name} <span className="text-slate-400">en</span> {byId.get(y)!.name}
              </span>
              <span className="text-slate-500">trekken elkaar niet</span>
              <Button
                variant="ghost"
                onClick={() => onChange({ ...rules, exclusions: pairs.filter(([p, q]) => !(p === x && q === y)) })}
                aria-label={`Uitsluiting ${byId.get(x)!.name} en ${byId.get(y)!.name} verwijderen`}
              >
                ✕
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {select(a, setA, 'Eerste persoon', b)}
        <span className="text-sm text-slate-500">en</span>
        {select(b, setB, 'Tweede persoon', a)}
        <Button onClick={add} disabled={!a || !b}>
          Niet elkaar
        </Button>
      </div>
    </More>
  );
}
