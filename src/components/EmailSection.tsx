import { useEffect, useState, type ReactNode } from 'react';
import {
  checkGoogleScript,
  checkServer,
  looksLikeGoogleScriptUrl,
  mailtoLink,
  MailServerError,
  sendAssignments,
  sendGoogleTestMail,
  sendLinksViaGoogle,
  sendTestMail,
  type MailResult,
} from '../lib/mail';
import { compareByKlasAndName, isValidEmail } from '../lib/participants';
import { makeQrUrls } from '../lib/printing';
import * as storage from '../lib/storage';
import type { Draw, MailMethod, Settings } from '../lib/types';
import type { CardData } from './PrintArea';
import { Button, inputClass, Notice, Section } from './ui';

interface Props {
  step: number;
  cards: CardData[];
  draw: Draw | null;
  ready: boolean;
  settings: Settings;
  onSettingsChange: (s: Settings) => void;
}

const DOCS = 'https://github.com/max-yousif/gotcha/blob/main';
const PASSWORD_KEY = 'gotcha.mailPassword';

const METHODS: { id: MailMethod; title: string; text: string }[] = [
  {
    id: 'google',
    title: 'Via je eigen Gmail',
    text: 'Eén klik voor iedereen. De mail bevat een geheime link. Eenmalig 5 minuten instellen.',
  },
  {
    id: 'manual',
    title: 'Zelf per persoon',
    text: 'Geen instellingen. Per persoon één klik, daarna zelf op Verzenden drukken.',
  },
  {
    id: 'brevo',
    title: 'Via Brevo (gevorderd)',
    text: 'De naam van het doelwit staat in de mail zelf. Vraagt een Brevo- en Cloudflare-account.',
  },
];

function readSessionPassword(): string {
  try {
    return sessionStorage.getItem(PASSWORD_KEY) ?? '';
  } catch {
    return '';
  }
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

export default function EmailSection({ step, cards, draw, ready, settings, onSettingsChange }: Props) {
  const [password, setPassword] = useState(readSessionPassword);
  const [testTo, setTestTo] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    setSent(draw ? storage.loadSent(draw.createdAt) : new Set());
    setFailed(new Map());
  }, [draw]);

  useEffect(() => {
    try {
      sessionStorage.setItem(PASSWORD_KEY, password);
    } catch {
      // geen sessie-opslag: dan typ je het wachtwoord gewoon opnieuw
    }
  }, [password]);

  const method = settings.mailMethod;
  // Altijd per klas en naam, nooit in kettingvolgorde (zie cardsFromDraw). Dit bepaalt ook de
  // volgorde waarin de mails vertrekken, en dus de volgorde in de map Verzonden.
  const withEmail = cards.filter((c) => c.player.email.trim()).sort((a, b) => compareByKlasAndName(a.player, b.player));
  const valid = withEmail.filter((c) => isValidEmail(c.player.email));
  const invalidCount = withEmail.length - valid.length;
  const todo = valid.filter((c) => !sent.has(c.player.id));
  const what = settings.theme === 'gotcha' ? 'doelwit' : 'geheime persoon';

  const googleUrl = settings.googleScriptUrl.trim();
  const server = settings.mailServer.trim();
  const address = method === 'google' ? googleUrl : server;
  const canSend = method !== 'manual' && address !== '' && password !== '';

  const googleOpts = { url: googleUrl, password, eventName: settings.eventName, theme: settings.theme, rules: settings.rules };
  const brevoOpts = { server, password, eventName: settings.eventName, theme: settings.theme, rules: settings.rules };

  const setMethod = (m: MailMethod) => {
    setMessage(null);
    onSettingsChange({ ...settings, mailMethod: m });
  };

  const markSent = (ids: string[]) => {
    const next = new Set(sent);
    ids.forEach((id) => next.add(id));
    setSent(next);
    if (draw) storage.saveSent(draw.createdAt, next);
  };

  const run = async (label: string, list: CardData[]) => {
    setBusy(label);
    setMessage(null);
    try {
      const progress = (done: number) => setBusy(`${label} (${done}/${list.length})`);
      const result: MailResult =
        method === 'google' ? await sendLinksViaGoogle(googleOpts, list, progress) : await sendAssignments(brevoOpts, list, progress);
      // Twee deelnemers kunnen hetzelfde adres hebben (bv. een gezinsadres).
      const idsFor = (email: string) => list.filter((c) => c.player.email.trim() === email).map((c) => c.player.id);
      const nextFailed = new Map(failed);
      result.sent.forEach((e) => idsFor(e).forEach((id) => nextFailed.delete(id)));
      result.failed.forEach((f) => idsFor(f.to).forEach((id) => nextFailed.set(id, f.error)));
      setFailed(nextFailed);
      markSent(result.sent.flatMap(idsFor));
      setMessage(
        result.failed.length === 0
          ? { tone: 'ok', text: `${result.sent.length} van ${list.length} e-mails verstuurd.` }
          : { tone: 'warn', text: `${result.sent.length} verstuurd, ${result.failed.length} mislukt (zie de lijst).` },
      );
    } catch (e) {
      setMessage({ tone: 'warn', text: e instanceof MailServerError ? e.message : 'Er ging iets mis bij het versturen.' });
    } finally {
      setBusy(null);
    }
  };

  const sendAll = () => {
    if (todo.length === 0) return;
    const how =
      method === 'google'
        ? `Elke deelnemer krijgt vanuit je Gmail een geheime link naar zijn ${what}.`
        : `Elke deelnemer krijgt zijn ${what} rechtstreeks in de mailbox.`;
    if (confirm(`${todo.length} e-mails versturen? ${how}`)) void run('Bezig met versturen', todo);
  };

  const sendTest = async () => {
    setBusy('Testmail versturen');
    setMessage(null);
    try {
      const r = method === 'google' ? await sendGoogleTestMail(googleOpts, testTo) : await sendTestMail(brevoOpts, testTo);
      setMessage(
        r.failed.length === 0
          ? { tone: 'ok', text: `Testmail verstuurd naar ${testTo}. Kijk ook even in je spammap.` }
          : { tone: 'warn', text: `Testmail mislukt: ${r.failed[0].error}` },
      );
    } catch (e) {
      setMessage({ tone: 'warn', text: e instanceof MailServerError ? e.message : 'Er ging iets mis bij het versturen.' });
    } finally {
      setBusy(null);
    }
  };

  const check = async () => {
    setBusy('Controleren');
    setMessage(null);
    const r = method === 'google' ? await checkGoogleScript(googleUrl) : await checkServer(server);
    setMessage({ tone: r.ok ? 'ok' : 'warn', text: r.bericht });
    setBusy(null);
  };

  /** Opent je eigen mailprogramma met enkel de geheime link (niet zelf aanklikken!). */
  const prepareMail = async (card: CardData) => {
    const urls = await makeQrUrls([card], settings.eventName, settings.theme, settings.rules);
    window.location.href = mailtoLink(card.player.email, card.player.name, settings.eventName || 'het spel', urls.get(card.player.id)!);
    markSent([card.player.id]);
  };

  return (
    <Section step={step} title="E-mail versturen" aside={withEmail.length > 0 && `${withEmail.length} met e-mail`}>
      {!ready ? (
        <Notice>Maak eerst de ketting (stap 3).</Notice>
      ) : withEmail.length === 0 ? (
        <Notice>Niemand heeft een e-mailadres. Gebruik de kaartjes, of vul e-mailadressen in bij de deelnemers.</Notice>
      ) : (
        <div className="space-y-5">
          <p className="text-sm text-slate-700">
            Wie een e-mailadres heeft, krijgt zijn {what} per mail. Deelnemers zonder e-mail krijgen een kaartje (stap 4: "enkel
            deelnemers zonder e-mail").
          </p>

          <fieldset>
            <legend className="mb-2 font-medium">Hoe verstuur je?</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {METHODS.map((m) => (
                <label
                  key={m.id}
                  className={`cursor-pointer rounded-xl border-2 p-3 text-sm ${
                    method === m.id ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <input type="radio" name="mailMethod" value={m.id} checked={method === m.id} onChange={() => setMethod(m.id)} className="sr-only" />
                  <span className="block font-semibold">{m.title}</span>
                  <span className="mt-1 block text-slate-600">{m.text}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {method !== 'brevo' && (
            <Notice>
              De mail bevat een <strong>geheime link</strong>, geen naam. Wie de link opent, ziet zijn {what}. In je map{' '}
              <em>Verzonden</em> zie je dus niet wie wie heeft, zolang je de links zelf niet aanklikt.
            </Notice>
          )}

          {method !== 'manual' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {method === 'google' ? (
                  <Field label="Link van je Google-script">
                    <input
                      className={inputClass}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      value={settings.googleScriptUrl}
                      onChange={(e) => onSettingsChange({ ...settings, googleScriptUrl: e.target.value })}
                    />
                  </Field>
                ) : (
                  <Field label="Adres van je e-mailserver">
                    <input
                      className={inputClass}
                      placeholder="https://gotcha-mail.jouwnaam.workers.dev"
                      value={settings.mailServer}
                      onChange={(e) => onSettingsChange({ ...settings, mailServer: e.target.value })}
                    />
                  </Field>
                )}
                <Field label={method === 'google' ? 'Wachtwoord uit het script' : 'Organisatorwachtwoord'}>
                  <input type="password" autoComplete="current-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
              </div>

              {method === 'google' && googleUrl && !looksLikeGoogleScriptUrl(googleUrl) && (
                <Notice tone="warn">
                  Dit lijkt geen link van een Google-script. Die begint met https://script.google.com/macros/s/ en eindigt op /exec.
                </Notice>
              )}

              {!address ? (
                <Notice>
                  Nog niet ingesteld? Volg de{' '}
                  <a
                    href={method === 'google' ? `${DOCS}/google/README.md` : `${DOCS}/api/README.md`}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    stap-voor-stap uitleg
                  </a>{' '}
                  {method === 'google' ? '(gratis, ongeveer 5 minuten, enkel een Google-account nodig).' : '(Brevo + Cloudflare, ongeveer 15 minuten).'}
                </Notice>
              ) : (
                <div>
                  <Button onClick={() => void check()} disabled={busy !== null}>
                    {method === 'google' ? 'Controleer het Google-script' : 'Controleer de e-mailserver'}
                  </Button>
                </div>
              )}

              <div className="flex flex-wrap items-end gap-2">
                <label className="block grow sm:max-w-xs">
                  <span className="mb-1 block text-sm font-medium">Eerst testen? Je eigen e-mailadres</span>
                  <input type="email" className={inputClass} value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="jij@voorbeeld.be" />
                </label>
                <Button onClick={() => void sendTest()} disabled={!canSend || !isValidEmail(testTo) || busy !== null}>
                  Testmail versturen
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" onClick={sendAll} disabled={!canSend || todo.length === 0 || busy !== null} className="px-6 py-3 text-base">
                  ✉️ Verstuur naar {todo.length} {todo.length === 1 ? 'deelnemer' : 'deelnemers'}
                </Button>
                {busy && <span className="text-sm text-slate-600">{busy}...</span>}
              </div>
            </>
          )}

          {method === 'manual' && (
            <p className="text-sm text-slate-700">
              Klik per persoon op <strong>Mail voorbereiden</strong>: je mailprogramma opent met de mail klaar. Druk daar zelf op{' '}
              <em>Verzenden</em>. Klik de link in de mail niet aan.
            </p>
          )}

          {message && <Notice tone={message.tone}>{message.text}</Notice>}
          {invalidCount > 0 && <Notice tone="warn">{invalidCount} e-mailadres(sen) kloppen niet; pas ze aan bij de deelnemers.</Notice>}

          <div className="max-h-80 overflow-auto rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <tbody>
                {withEmail.map((c) => {
                  const ok = isValidEmail(c.player.email);
                  const error = failed.get(c.player.id);
                  const done = sent.has(c.player.id);
                  return (
                    <tr key={c.player.id} className="border-t border-slate-100 first:border-t-0">
                      <td className="px-3 py-2">
                        {c.player.name}
                        <div className="text-xs text-slate-500">{c.player.email}</div>
                      </td>
                      <td className="px-3 py-2 text-sm">
                        {done ? (
                          <span className="text-emerald-700">✔ {method === 'manual' ? 'voorbereid' : 'verstuurd'}</span>
                        ) : error ? (
                          <span className="text-red-700">✕ {error}</span>
                        ) : !ok ? (
                          <span className="text-amber-700">ongeldig adres</span>
                        ) : (
                          <span className="text-slate-400">nog niet verstuurd</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        {ok &&
                          (method === 'manual' ? (
                            <Button onClick={() => void prepareMail(c)}>{done ? 'Opnieuw' : 'Mail voorbereiden'}</Button>
                          ) : (
                            <Button onClick={() => void run(`${c.player.name} versturen`, [c])} disabled={!canSend || busy !== null}>
                              {done ? 'Opnieuw' : 'Verstuur'}
                            </Button>
                          ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Section>
  );
}
