import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import RevealPage from '../src/components/RevealPage';
import { createRevealToken, readRevealToken } from '../src/lib/token';

const rules = 'Budget: max. €15. Cadeautjes afgeven op 20 december, ingepakt en met je naam erop!';

afterEach(cleanup);

describe('spelregels bij het doelwit', () => {
  it('reizen mee in de geheime link', async () => {
    const token = await createRevealToken({ p: 'Anna', t: 'Bert', k: '', e: 'Secret Santa', th: 'santa', r: rules });
    expect((await readRevealToken(token)).r).toBe(rules);
  });

  it('verschijnen op de onthulpagina na het tonen van het doelwit', async () => {
    const token = await createRevealToken({ p: 'Anna', t: 'Bert', k: '', e: 'Secret Santa', th: 'santa', r: rules });
    render(<RevealPage token={token} />);
    fireEvent.click(await screen.findByRole('button', { name: /Toon mijn geheime persoon/ }));
    expect(screen.getByText('Bert')).toBeTruthy();
    expect(screen.getByText(rules)).toBeTruthy();
  });

  it('een link zonder regels (oude kaartjes) werkt nog', async () => {
    const token = await createRevealToken({ p: 'Anna', t: 'Bert', k: '', e: 'Gotcha', th: 'gotcha' });
    render(<RevealPage token={token} />);
    fireEvent.click(await screen.findByRole('button', { name: /Toon mijn doelwit/ }));
    expect(screen.getByText('Bert')).toBeTruthy();
  });

  it('spelregels van de maximale lengte passen in de link voor een bestaand Google-script', async () => {
    const long = 'Koop een cadeautje van maximum vijftien euro en geef het af op de laatste schooldag. '.repeat(4).slice(0, 250);
    const token = await createRevealToken({
      p: 'Anne-Sophie Vandenbroucke',
      t: 'Mohamed El Amrani-Verstraeten',
      k: '6B',
      e: 'Secret Santa familie 2026',
      th: 'santa',
      r: long,
    });
    expect(token.length).toBeLessThanOrEqual(600);
  });
});
