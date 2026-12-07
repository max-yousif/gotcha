export interface Participant {
  id: string;
  name: string;
  klas: string;
  email: string;
  /** Verlanglijstje (optioneel), te zien voor wie deze persoon trekt. */
  wish?: string;
  /** Id van de inschrijving als deze persoon zich zelf inschreef. */
  signupId?: string;
}

export type ThemeId = 'gotcha' | 'santa' | 'valentine';

export interface Settings {
  theme: ThemeId;
  eventName: string;
  rules: string;
  /** De organisator speelt mee → blinde modus. */
  playing: boolean;
  /** Wat er op de achterkant van een kaartje staat. */
  cardType: CardType;
  flip: Flip;
  /** Laatst gekozen manier van verdelen in stap 3 (leeg = automatisch). */
  delivery?: Delivery;
  /** Hoe de e-mails vertrekken. */
  mailMethod: MailMethod;
  /** Link van het Google-script (web-app), eindigt op /exec. */
  googleScriptUrl: string;
  /** Adres van de e-mailserver (Cloudflare Worker), bv. https://gotcha-mail.naam.workers.dev */
  mailServer: string;
  /** Inschrijflink: id van de lijst in het Google-script (per spel). */
  signupList?: string;
  /** Inschrijvingen die al eens opgehaald werden (zodat verwijderde niet terugkomen). */
  seenSignups?: string[];
  /** Vraag bij de inschrijving ook een verlanglijstje (standaard niet). */
  askWishes?: boolean;
  /** Afbeelding of logo op de kaartjes (verkleinde data-URL). */
  logo?: string;
}

/**
 * google: geheime link via je eigen Gmail (Google-script), één klik voor iedereen.
 * manual: per persoon een mail voorbereiden in je eigen mailprogramma.
 * brevo: naam van het doelwit in de mail, via Brevo + Cloudflare.
 */
export type MailMethod = 'google' | 'manual' | 'brevo';

export type Delivery = 'cards' | 'email';

/**
 * names: het doelwit staat op de achterkant.
 * qr: QR-code op de achterkant; de leerling scant en ziet het doelwit op de website.
 * qr-front: naam + QR-code samen op de voorkant, enkelzijdig afdrukken.
 */
export type CardType = 'names' | 'qr' | 'qr-front';

/** Kaartjes met een QR-code (de links moeten vooraf aangemaakt worden). */
export const usesQr = (t: CardType) => t === 'qr' || t === 'qr-front';

export interface Draw {
  /** Volgorde van de lus (participant-id's). */
  order: string[];
  createdAt: string;
  /** Regels waarmee getrokken werd (zie rulesKey); ontbreekt bij oude trekkingen. */
  rulesKey?: string;
}

/** Wie wie niet mag trekken. */
export interface DrawRules {
  /** Paren die elkaar niet mogen trekken (in beide richtingen). */
  exclusions: [string, string][];
  /** Niemand trekt iemand uit zijn eigen klas. */
  avoidSameKlas: boolean;
}

/** Hoe de printer het blad omdraait bij recto-verso. */
export type Flip = 'long' | 'short';
