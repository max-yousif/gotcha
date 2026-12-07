import { fromBase64Url, toBase64Url } from './base64';
import { callGoogle, MailServerError } from './mail';
import { newId } from './participants';
import type { Participant, ThemeId } from './types';

/** Wat er in de inschrijflink zit. */
export interface SignupLinkData {
  /** link van het Google-script */
  s: string;
  /** lijst-id (willekeurig, per spel) */
  l: string;
  /** naam van het spel */
  e: string;
  th: ThemeId;
  /** 1 = vraag ook een verlanglijstje */
  w?: 1;
}

export interface Signup {
  id: string;
  name: string;
  email: string;
  wish: string;
  at: string;
}

export const SIGNUP_PREFIX = '#/inschrijven/';

const isLocalHost = () => ['localhost', '127.0.0.1'].includes(location.hostname);

/** Enkel echte Google-scripts (en lokaal tijdens het testen), zodat niemand een valse link kan maken. */
function allowedScriptUrl(url: string): boolean {
  if (/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)) return true;
  return isLocalHost() && /^http:\/\/localhost(:\d+)?\//.test(url);
}

/** Nieuw willekeurig lijst-id, bv. bij een nieuw spel. */
export function newListId(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(12)));
}

export function makeSignupLink(baseUrl: string, data: SignupLinkData): string {
  return `${baseUrl}${SIGNUP_PREFIX}${toBase64Url(new TextEncoder().encode(JSON.stringify(data)))}`;
}

/** Leest de inschrijflink; null als ze niet klopt. */
export function readSignupLink(token: string): SignupLinkData | null {
  try {
    const d = JSON.parse(new TextDecoder().decode(fromBase64Url(token))) as SignupLinkData;
    if (typeof d.s !== 'string' || !allowedScriptUrl(d.s.trim()) || !/^[A-Za-z0-9_-]{8,40}$/.test(d.l)) return null;
    return { s: d.s.trim(), l: d.l, e: typeof d.e === 'string' ? d.e.slice(0, 80) : '', th: d.th, ...(d.w === 1 ? { w: 1 } : {}) };
  } catch {
    return null;
  }
}

async function post<T>(url: string, body: object): Promise<T> {
  const r = await callGoogle<T>(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
  });
  if (r.error) {
    // Een script van vóór december 2026 kent geen inschrijvingen.
    if (r.error === 'Geen ontvangers.') {
      throw new MailServerError('Je Google-script is een oudere versie. Werk het bij naar de nieuwste versie (zie de uitleg).');
    }
    throw new MailServerError(r.error);
  }
  return r;
}

/** Inschrijven (of je inschrijving wijzigen met het id van daarnet). */
export async function submitSignup(
  link: SignupLinkData,
  person: { id?: string; name: string; email: string; wish: string },
): Promise<{ id: string }> {
  try {
    return await post<{ id: string }>(link.s, { action: 'inschrijven', lijst: link.l, ...person });
  } catch (e) {
    if (e instanceof MailServerError && e.message === 'Het wachtwoord klopt niet.') {
      // Ouder script: kent "inschrijven" niet en vraagt dan een wachtwoord.
      throw new MailServerError('Inschrijven lukt nog niet: de organisator moet het Google-script eerst bijwerken.');
    }
    throw e;
  }
}

export async function signupIsOpen(link: SignupLinkData): Promise<boolean> {
  const r = await callGoogle<{ open?: boolean }>(`${link.s}?lijst=${encodeURIComponent(link.l)}`);
  return r.open === true;
}

export function fetchSignups(url: string, password: string, lijst: string) {
  return post<{ inschrijvingen: Signup[]; open: boolean }>(url, { action: 'ophalen', password, lijst });
}

export function setSignupOpen(url: string, password: string, lijst: string, open: boolean) {
  return post<{ open: boolean }>(url, { action: open ? 'openen' : 'sluiten', password, lijst });
}

export function clearSignups(url: string, password: string, lijst: string) {
  return post<{ ok: boolean }>(url, { action: 'wissen', password, lijst });
}

/**
 * Voegt opgehaalde inschrijvingen toe aan de deelnemers.
 * - Nieuwe inschrijving: nieuwe deelnemer.
 * - Al bekende inschrijving: naam, e-mail en verlanglijstje bijwerken.
 * - Inschrijving die de organisator verwijderde (wel in `seen`, niet meer in de lijst): niet opnieuw toevoegen.
 */
export function mergeSignups(participants: readonly Participant[], signups: readonly Signup[], seen: readonly string[]) {
  const seenSet = new Set(seen);
  let added = 0;
  let updated = 0;
  const next = participants.map((p) => {
    const s = p.signupId ? signups.find((x) => x.id === p.signupId) : undefined;
    if (!s) return p;
    const wish = s.wish.trim() || undefined;
    if (s.name === p.name && s.email === p.email && wish === (p.wish?.trim() || undefined)) return p;
    updated++;
    return { ...p, name: s.name, email: s.email, wish };
  });
  for (const s of signups) {
    if (seenSet.has(s.id) || next.some((p) => p.signupId === s.id)) continue;
    next.push({ id: newId(), name: s.name, klas: '', email: s.email, ...(s.wish.trim() ? { wish: s.wish.trim() } : {}), signupId: s.id });
    seenSet.add(s.id);
    added++;
  }
  return { participants: next, seen: [...seenSet], added, updated };
}
