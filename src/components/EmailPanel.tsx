import { useEffect, useState } from 'react';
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
import { loadPassword, savePassword } from '../lib/password';
import { makeQrUrls } from '../lib/printing';
import * as storage from '../lib/storage';
import type { Draw, MailMethod, Settings } from '../lib/types';
import type { CardData } from './PrintArea';
import { useConfirm } from './confirm';
import { Button, inputClass, Notice, Tiles } from './ui';

interface Props {
  cards: CardData[];
  draw: Draw | null;
  settings: Settings;
  onSettingsChange: (s: Settings) => void;
  /** Naar de kaartjes voor wie geen e-mailadres heeft. */
  onPrintForOthers: () => void;
}

const DOCS = 'https://github.com/max-yousif/gotcha/blob/main';

const METHOD_LABEL: Record<MailMethod, string> = {
  google: 'via je Gmail',
  manual: 'zelf per persoon, vanuit je mailprogramma',
  brevo: 'via Brevo',
};

export default function EmailPanel({ cards, draw, settings, onSettingsChange, onPrintForOthers }: Props) {
  const method = settings.mailMethod;
  const googleUrl = settings.googleScriptUrl.trim();
  const server = settings.mailServer.trim();
  const configured = method === 'manual' || (method === 'google' ? googleUrl !== '' : server !== '');

  const [password, setPassword] = useState(loadPassword);
  const confirm = useConfirm();
  const [setupOpen, setSetupOpen] = useState(!configured);
  const [testTo, setTestTo] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    setSent(draw ? storage.loadSent(draw.createdAt) : new Set());
    setFailed(new Map());
  }, [draw]);

  useEffect(() => savePassword(password), [password]);

  // Altijd per klas en naam, nooit in kettingvolgorde (zie cardsFromDraw). Dit bepaalt ook de
  // volgorde waarin de mails vertrekken, en dus de volgorde in de map Verzonden.
  const withEmail = cards.filter((c) => c.player.email.trim()).sort((a, b) => compareByKlasAndName(a.player, b.player));
  const withoutEmail = cards.length - withEmail.length;
  const valid = withEmail.filter((c) => isValidEmail(c.player.email));
  const invalidCount = withEmail.length - valid.length;
  const todo = valid.filter((c) => !sent.has(c.player.id));
  const canSend = method !== 'manual' && configured && password !== '';

  const googleOpts = { url: googleUrl, password, eventName: settings.eventName, theme: settings.theme, rules: settings.rules };
  const brevoOpts = { server, password, eventName: settings.eventName, theme: settings.theme, rules: settings.rules };

  const markSent = (ids: string[]) => {
    const next = new Set(sent);
    ids.forEach((id) => next.add(id));
    setSent(next);
    if (draw) storage.saveSent(draw.createdAt, next);
  };

  const fail = (e: unknown) =>
    setMessage({ tone: 'warn', text: e instanceof MailServerError ? e.message : 'Er ging iets mis bij het versturen.' });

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
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const sendAll = async () => {
    if (todo.length > 0 && (await confirm(`${todo.length} e-mails versturen?`, { confirmLabel: 'Versturen' }))) void run('Bezig met versturen', todo);
  };

  /** Herinnering: iedereen nog eens dezelfde mail sturen (bv. een paar dagen voor de uitwisseling). */
  const remindAll = async () => {
    if (await confirm(`Iedereen (${valid.length}) nog eens dezelfde mail sturen, als herinnering?`, { confirmLabel: 'Herinnering sturen' })) {
      void run('Herinnering versturen', valid);
    }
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
      fail(e);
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

  if (withEmail.length === 0) {
    return (
      <Notice>
        Niemand heeft een e-mailadres. Vul ze in bij stap 2 (bv. <em>Anna Peeters, anna@gmail.com</em>), of druk kaartjes af.
      </Notice>
    );
  }

  return (
    <div className="space-y-5">
      {/* Instellen: eenmalig, daarna ingeklapt. */}
      {setupOpen ? (
        <div className="space-y-4 rounded-xl border border-slate-200 p-4">
          <p className="font-medium">Hoe wil je de mails versturen?</p>
          <Tiles
            name="mailMethod"
            value={method}
            onChange={(m) => {
              setMessage(null);
              onSettingsChange({ ...settings, mailMethod: m });
            }}
            options={[
              { id: 'google', title: 'Via je Gmail', text: 'Eén klik voor iedereen. Eenmalig 5 minuten instellen.' },
              { id: 'manual', title: 'Zelf per persoon', text: 'Niets instellen. Per persoon een mail klaarzetten en zelf versturen.' },
              { id: 'brevo', title: 'Via Brevo', text: 'Voor gevorderden: de naam staat in de mail zelf.' },
            ]}
          />

          {method !== 'manual' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">{method === 'google' ? 'Link van je Google-script' : 'Adres van je e-mailserver'}</span>
                  <input
                    className={inputClass}
                    placeholder={method === 'google' ? 'https://script.google.com/macros/s/.../exec' : 'https://gotcha-mail.jouwnaam.workers.dev'}
                    value={method === 'google' ? settings.googleScriptUrl : settings.mailServer}
                    onChange={(e) =>
                      onSettingsChange(method === 'google' ? { ...settings, googleScriptUrl: e.target.value } : { ...settings, mailServer: e.target.value })
                    }
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">Wachtwoord</span>
                  <input type="password" autoComplete="current-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
              </div>
              {method === 'google' && googleUrl && !looksLikeGoogleScriptUrl(googleUrl) && (
                <Notice tone="warn">Dit lijkt geen link van een Google-script. Die begint met https://script.google.com/macros/s/ en eindigt op /exec.</Notice>
              )}
              <p className="text-sm text-slate-600">
                Nog niet ingesteld?{' '}
                <a href={`${DOCS}/${method === 'google' ? 'google' : 'api'}/README.md`} target="_blank" rel="noreferrer" className="underline">
                  Bekijk de uitleg
                </a>{' '}
                {method === 'google' ? '(gratis, 5 minuten, enkel een Google-account).' : '(Brevo + Cloudflare, 15 minuten).'}
              </p>
              <div className="flex flex-wrap items-end gap-2">
                <Button onClick={() => void check()} disabled={!configured || busy !== null}>
                  Controleer
                </Button>
                <input
                  type="email"
                  className={`${inputClass} max-w-56`}
                  value={testTo}
                  onChange={(e) => setTestTo(e.target.value)}
                  placeholder="jouw e-mailadres"
                  aria-label="Je eigen e-mailadres voor een testmail"
                />
                <Button onClick={() => void sendTest()} disabled={!canSend || !isValidEmail(testTo) || busy !== null}>
                  Testmail sturen
                </Button>
              </div>
            </>
          )}

          {configured && (
            <Button variant="primary" onClick={() => setSetupOpen(false)}>
              Klaar
            </Button>
          )}
        </div>
      ) : (
        <p className="text-sm text-slate-600">
          Versturen {METHOD_LABEL[method]}.{' '}
          <Button variant="ghost" onClick={() => setSetupOpen(true)}>
            Wijzigen
          </Button>
        </p>
      )}

      {method !== 'brevo' && (
        <p className="text-sm text-slate-600">
          De mail bevat een geheime link, geen naam. Zo zie jij in je map <em>Verzonden</em> niet wie wie heeft. Klik de links zelf niet
          aan.
        </p>
      )}

      {method !== 'manual' && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={() => void sendAll()} disabled={!canSend || todo.length === 0 || busy !== null} className="px-6 py-3 text-base">
            {todo.length === 0 ? '✔ Iedereen heeft een mail' : `✉️ Verstuur ${todo.length} ${todo.length === 1 ? 'mail' : 'mails'}`}
          </Button>
          {todo.length === 0 && valid.length > 0 && (
            <Button variant="ghost" onClick={() => void remindAll()} disabled={!canSend || busy !== null}>
              Iedereen nog eens mailen (herinnering)
            </Button>
          )}
          {busy && <span className="text-sm text-slate-600">{busy}...</span>}
          {!canSend && configured && !password && <span className="text-sm text-slate-600">Vul eerst je wachtwoord in (Wijzigen).</span>}
        </div>
      )}

      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {invalidCount > 0 && <Notice tone="warn">{invalidCount} e-mailadres(sen) kloppen niet; pas ze aan bij stap 2.</Notice>}

      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {withEmail.map((c) => {
          const ok = isValidEmail(c.player.email);
          const error = failed.get(c.player.id);
          const done = sent.has(c.player.id);
          return (
            <li key={c.player.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
              <div className="min-w-0 grow">
                {c.player.name}
                <div className="truncate text-xs text-slate-500">{c.player.email}</div>
              </div>
              <span className={done ? 'text-emerald-700' : error ? 'text-red-700' : !ok ? 'text-amber-700' : 'text-slate-400'}>
                {done ? `✔ ${method === 'manual' ? 'klaargezet' : 'verstuurd'}` : error ? `✕ ${error}` : !ok ? 'ongeldig adres' : 'nog niet'}
              </span>
              {ok &&
                (method === 'manual' ? (
                  <Button onClick={() => void prepareMail(c)}>{done ? 'Opnieuw' : 'Mail klaarzetten'}</Button>
                ) : (
                  (done || error) && (
                    <Button variant="ghost" onClick={() => void run(`${c.player.name} versturen`, [c])} disabled={!canSend || busy !== null}>
                      Opnieuw
                    </Button>
                  )
                ))}
            </li>
          );
        })}
      </ul>

      {withoutEmail > 0 && (
        <Notice>
          {withoutEmail === 1 ? '1 deelnemer heeft geen e-mailadres en krijgt' : `${withoutEmail} deelnemers hebben geen e-mailadres en krijgen`} dus
          een kaartje.{' '}
          <Button variant="ghost" onClick={onPrintForOthers}>
            Kaartjes voor hen afdrukken
          </Button>
        </Notice>
      )}
    </div>
  );
}
