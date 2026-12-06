import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import EmailSection from '../src/components/EmailSection';
import type { CardData } from '../src/components/PrintArea';
import { targetsFromChain } from '../src/lib/chain';
import { cardsFromDraw } from '../src/lib/printing';
import type { Draw, Participant, Settings } from '../src/lib/types';

// Kettingvolgorde Eva → Bart → Daan → Anna → Cas → Eva: alfabetisch is dat een heel andere volgorde.
const people: Participant[] = ['Anna', 'Bart', 'Cas', 'Daan', 'Eva'].map((name) => ({
  id: name.toLowerCase(),
  name,
  klas: '',
  email: `${name.toLowerCase()}@x.be`,
}));
const draw: Draw = { order: ['eva', 'bart', 'daan', 'anna', 'cas'], createdAt: '2026-12-06T10:00:00.000Z' };
const alphabetical = ['Anna', 'Bart', 'Cas', 'Daan', 'Eva'];

const settings: Settings = {
  theme: 'santa',
  eventName: 'Secret Santa',
  rules: '',
  playing: true,
  cardType: 'names',
  flip: 'long',
  mailMethod: 'manual',
  googleScriptUrl: '',
  mailServer: '',
};

describe('de kettingvolgorde is nergens te zien', () => {
  it('cardsFromDraw geeft de spelers alfabetisch, niet in kettingvolgorde', () => {
    const cards = cardsFromDraw(draw, people);
    expect(cards.map((c) => c.player.name)).toEqual(alphabetical);
    // De koppelingen zelf blijven juist.
    const targets = targetsFromChain(draw.order);
    cards.forEach((c) => expect(c.target.id).toBe(targets.get(c.player.id)));
  });

  it('stap 5 toont de deelnemers alfabetisch, ook als de invoer in kettingvolgorde staat', () => {
    const t = targetsFromChain(draw.order);
    const byId = new Map(people.map((p) => [p.id, p]));
    const inChainOrder: CardData[] = draw.order.map((id) => ({ player: byId.get(id)!, target: byId.get(t.get(id)!)! }));
    const { container } = render(
      <EmailSection step={5} cards={inChainOrder} draw={draw} ready settings={settings} onSettingsChange={() => {}} />,
    );
    // Eerste cel = naam, gevolgd door het e-mailadres in een eigen regel.
    const rows = [...container.querySelectorAll('tbody tr')].map((tr) => tr.querySelector('td')!.firstChild!.textContent);
    expect(rows).toEqual(alphabetical);
  });
});
