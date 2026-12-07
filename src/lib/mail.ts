import type { CardData } from '../components/PrintArea';
import { createRevealToken } from './token';
import type { ThemeId } from './types';

/** Zelfde limiet als de Worker (api/worker.ts). */
const BATCH = 50;

export interface MailResult {
  sent: string[];
  failed: { to: string; error: string }[];
}

export class MailServerError extends Error {}

interface MailOptions {
  server: string;
  password: string;
  eventName: string;
  theme: ThemeId;
  rules: string;
}

async function post(
  opts: MailOptions,
  messages: { to: string; name: string; target: string; targetKlas: string; targetWish?: string }[],
): Promise<MailResult> {
  let res: Response;
  try {
    res = await fetch(`${opts.server.replace(/\/+$/, '')}/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: opts.password, eventName: opts.eventName, theme: opts.theme, rules: opts.rules, messages }),
    });
  } catch {
    throw new MailServerError('De e-mailserver is niet bereikbaar. Klopt het adres?');
  }
  const body = (await res.json().catch(() => ({}))) as Partial<MailResult> & { error?: string };
  if (!res.ok) throw new MailServerError(body.error ?? `De e-mailserver gaf een fout (${res.status}).`);
  return { sent: body.sent ?? [], failed: body.failed ?? [] };
}

/** Verstuurt per groep van 50; de inhoud gaat rechtstreeks naar de server en wordt hier nergens getoond. */
export async function sendAssignments(opts: MailOptions, cards: readonly CardData[], onProgress?: (done: number) => void): Promise<MailResult> {
  const total: MailResult = { sent: [], failed: [] };
  for (let i = 0; i < cards.length; i += BATCH) {
    const batch = cards.slice(i, i + BATCH).map(({ player, target }) => ({
      to: player.email.trim(),
      name: player.name,
      target: target.name,
      targetKlas: target.klas,
      targetWish: target.wish?.trim() ?? '',
    }));
    const r = await post(opts, batch);
    total.sent.push(...r.sent);
    total.failed.push(...r.failed);
    onProgress?.(Math.min(i + BATCH, cards.length));
  }
  return total;
}

/** Vraagt de controlepagina van de e-mailserver op (zonder wachtwoord). */
export async function checkServer(server: string): Promise<{ ok: boolean; bericht: string }> {
  try {
    const res = await fetch(`${server.trim().replace(/\/+$/, '')}/`);
    const body = (await res.json()) as { ok?: boolean; bericht?: string };
    if (typeof body.ok !== 'boolean') throw new Error();
    return { ok: body.ok, bericht: body.bericht ?? '' };
  } catch {
    return { ok: false, bericht: 'Geen Gotcha-e-mailserver gevonden op dit adres. Klopt het adres (begint met https://)?' };
  }
}

/** Testmail naar de organisator, met een verzonnen doelwit. */
export function sendTestMail(opts: MailOptions, to: string): Promise<MailResult> {
  return post(opts, [{ to: to.trim(), name: 'Organisator', target: 'Voorbeeld Doelwit', targetKlas: '' }]);
}

/** mailto-link voor je eigen mailprogramma; bevat enkel de geheime link, nooit de naam van het doelwit. */
export function mailtoLink(to: string, name: string, eventName: string, revealUrl: string): string {
  const subject = `Jouw geheime opdracht voor ${eventName}`;
  const body = [
    `Hallo ${name},`,
    '',
    `Open deze link om te zien wie je hebt voor ${eventName}. Zorg dat niemand meekijkt!`,
    '',
    revealUrl,
    '',
    'Veel plezier!',
  ].join('\n');
  return `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/* ---------- Via je eigen Gmail (google/Code.gs) ---------- */

interface GoogleOptions {
  url: string;
  password: string;
  eventName: string;
  theme: ThemeId;
  /** spelregels of boodschap uit stap 1, verschijnt bij het doelwit na het openen van de link */
  rules: string;
}

/** Langste link die het Google-script aanvaardt; scripts van vóór december 2026: 600. */
const MAX_TOKEN = 1500;
const OLD_SCRIPT_MAX_TOKEN = 600;

async function googleToken(opts: GoogleOptions, p: string, t: string, k: string, w = ''): Promise<string> {
  const token = await createRevealToken({
    p,
    t,
    k,
    e: opts.eventName,
    th: opts.theme,
    ...(w.trim() ? { w: w.trim() } : {}),
    ...(opts.rules.trim() ? { r: opts.rules.trim() } : {}),
  });
  if (token.length > MAX_TOKEN) {
    throw new MailServerError('De boodschap of het verlanglijstje is te lang om mee te sturen. Maak ze wat korter.');
  }
  return token;
}

/** Een Google-script-link ziet eruit als https://script.google.com/macros/s/.../exec */
export function looksLikeGoogleScriptUrl(url: string): boolean {
  return /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec\/?$/.test(url.trim());
}

export async function callGoogle<T>(url: string, init?: RequestInit): Promise<T & { error?: string }> {
  let res: Response;
  try {
    res = await fetch(url.trim(), init);
  } catch {
    throw new MailServerError('Het Google-script is niet bereikbaar. Klopt de link (eindigt op /exec)?');
  }
  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!body) {
    throw new MailServerError('Geen geldig antwoord van het Google-script. Staat "Wie heeft toegang" op "Iedereen"?');
  }
  return body;
}

async function postGoogle(opts: GoogleOptions, messages: { to: string; name: string; token: string }[]): Promise<MailResult> {
  // text/plain: Google-scripts aanvaarden geen CORS-voorcontrole, en zo is er geen nodig.
  const body = await callGoogle<Partial<MailResult>>(opts.url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ password: opts.password, eventName: opts.eventName, theme: opts.theme, messages }),
  });
  if (body.error) {
    // Een ouder script weigert langere links (boodschap + verlanglijstje) met deze melding.
    if (body.error.startsWith('Ongeldig e-mailadres, naam of link') && messages.some((m) => m.token.length > OLD_SCRIPT_MAX_TOKEN)) {
      throw new MailServerError(
        'Je Google-script is een oudere versie die geen lange boodschappen of verlanglijstjes aanvaardt. Werk het bij (zie de uitleg, "nieuwe versie") of maak de boodschap korter.',
      );
    }
    throw new MailServerError(body.error);
  }
  return { sent: body.sent ?? [], failed: body.failed ?? [] };
}

/** Verstuurt iedereen een mail met enkel zijn geheime link (geen namen van doelwitten). */
export async function sendLinksViaGoogle(opts: GoogleOptions, cards: readonly CardData[], onProgress?: (done: number) => void): Promise<MailResult> {
  const total: MailResult = { sent: [], failed: [] };
  for (let i = 0; i < cards.length; i += BATCH) {
    const batch = await Promise.all(
      cards.slice(i, i + BATCH).map(async ({ player, target }) => ({
        to: player.email.trim(),
        name: player.name,
        token: await googleToken(opts, player.name, target.name, target.klas, target.wish),
      })),
    );
    const r = await postGoogle(opts, batch);
    total.sent.push(...r.sent);
    total.failed.push(...r.failed);
    onProgress?.(Math.min(i + BATCH, cards.length));
  }
  return total;
}

/** Testmail via Gmail naar de organisator, met een verzonnen doelwit. */
export async function sendGoogleTestMail(opts: GoogleOptions, to: string): Promise<MailResult> {
  const token = await googleToken(opts, 'Organisator', 'Voorbeeld Doelwit', '');
  return postGoogle(opts, [{ to: to.trim(), name: 'Organisator', token }]);
}

/** Controlepagina van het Google-script (zonder wachtwoord). */
export async function checkGoogleScript(url: string): Promise<{ ok: boolean; bericht: string }> {
  try {
    const body = await callGoogle<{ ok?: boolean; bericht?: string }>(url);
    if (typeof body.ok !== 'boolean') throw new Error();
    return { ok: body.ok, bericht: body.bericht ?? '' };
  } catch (e) {
    return { ok: false, bericht: e instanceof MailServerError ? e.message : 'Geen Gotcha-script gevonden op deze link.' };
  }
}
