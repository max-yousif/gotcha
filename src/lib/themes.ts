import type { ThemeId } from './types';

export interface Theme {
  id: ThemeId;
  emoji: string;
  label: string;
  defaultEventName: string;
  /** Tekst boven de naam van het doelwit op de achterkant. */
  targetIntro: string;
  defaultRules: string;
  /** Korte uitleg op de keuzetegel en bovenaan de pagina. */
  tagline: string;
  /** Voorbeeld in het tekstvak voor de boodschap. */
  rulesPlaceholder: string;
  /** "doelwit" of "geheime persoon" */
  what: string;
}

export const THEMES: Record<ThemeId, Theme> = {
  gotcha: {
    id: 'gotcha',
    emoji: '🔪',
    label: 'Gotcha',
    defaultEventName: 'Gotcha',
    targetIntro: 'Jouw doelwit is',
    defaultRules:
      'Schakel je doelwit uit volgens de afspraken. Ben je zelf uitgeschakeld? ' +
      'Geef dan je kaartje of e-mail door aan wie jou uitschakelde: jouw doelwit wordt het nieuwe doelwit van die persoon.',
    tagline: 'Schakel elkaar uit tot er één winnaar overblijft.',
    rulesPlaceholder: 'bv. Uitschakelen door iets te laten aanraken. Niet in de klas of op de speelplaats.',
    what: 'doelwit',
  },
  santa: {
    id: 'santa',
    emoji: '🎅',
    label: 'Secret Santa',
    defaultEventName: 'Secret Santa',
    targetIntro: 'Jij koopt een cadeau voor',
    defaultRules: 'Koop een leuk cadeautje en hou geheim voor wie het is!',
    tagline: 'Iedereen koopt in het geheim een cadeautje voor iemand.',
    rulesPlaceholder: 'bv. Budget max. €15. Cadeaus afgeven op 20 december, ingepakt.',
    what: 'geheime persoon',
  },
  valentine: {
    id: 'valentine',
    emoji: '💘',
    label: 'Secret Valentine',
    defaultEventName: 'Secret Valentine',
    targetIntro: 'Jouw geheime valentijn is',
    defaultRules: 'Verras je valentijn met een anoniem briefje of attentie. Verklap niets!',
    tagline: 'Verras iemand met een anoniem briefje of attentie.',
    rulesPlaceholder: 'bv. Een briefje of attentie van max. €5, afgeven op 14 februari.',
    what: 'geheime valentijn',
  },
};
