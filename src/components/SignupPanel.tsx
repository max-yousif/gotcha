import { useCallback, useEffect, useState } from 'react';
import { looksLikeGoogleScriptUrl, MailServerError } from '../lib/mail';
import { loadPassword, savePassword } from '../lib/password';
import { siteBaseUrl } from '../lib/printing';
import { fetchSignups, makeSignupLink, mergeSignups, newListId, setSignupOpen } from '../lib/signup';
import type { Participant, Settings } from '../lib/types';
import { Button, inputClass, More, Notice } from './ui';

interface Props {
  participants: Participant[];
  onParticipantsChange: (p: Participant[]) => void;
  settings: Settings;
  onSettingsChange: (s: Settings) => void;
}

const DOCS = 'https://github.com/max-yousif/gotcha/blob/main/google/README.md';

/** Inschrijflink: iedereen vult zelf naam, e-mail (en eventueel verlanglijstje) in. */
export default function SignupPanel({ participants, onParticipantsChange, settings, onSettingsChange }: Props) {
  const [password, setPassword] = useState(loadPassword);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'warn' | 'info'; text: string } | null>(null);
  const [open, setOpen] = useState<boolean | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => savePassword(password), [password]);

  const url = settings.googleScriptUrl.trim();
  const ready = url !== '' && password !== '';
  const lijst = settings.signupList;

  // Eerste keer: een lijst-id voor dit spel aanmaken.
  useEffect(() => {
    if (ready && !lijst) onSettingsChange({ ...settings, signupList: newListId() });
  }, [ready, lijst, settings, onSettingsChange]);

  const link = lijst
    ? makeSignupLink(siteBaseUrl(), {
        s: url,
        l: lijst,
        e: settings.eventName,
        th: settings.theme,
        ...(settings.askWishes ? { w: 1 as const } : {}),
      })
    : '';

  const refresh = useCallback(
    async (quiet = false) => {
      if (!ready || !lijst) return;
      setBusy(true);
      if (!quiet) setMessage(null);
      try {
        const r = await fetchSignups(url, password, lijst);
        setOpen(r.open);
        const merged = mergeSignups(participants, r.inschrijvingen, settings.seenSignups ?? []);
        if (merged.added || merged.updated) onParticipantsChange(merged.participants);
        if (merged.seen.length !== (settings.seenSignups ?? []).length) onSettingsChange({ ...settings, seenSignups: merged.seen });
        const parts = [merged.added && `${merged.added} nieuw`, merged.updated && `${merged.updated} gewijzigd`].filter(Boolean);
        if (parts.length || !quiet) {
          setMessage({
            tone: parts.length ? 'ok' : 'info',
            text: parts.length
              ? `Inschrijvingen opgehaald: ${parts.join(', ')}.`
              : `Geen nieuwe inschrijvingen (${r.inschrijvingen.length} in totaal).`,
          });
        }
      } catch (e) {
        setMessage({ tone: 'warn', text: e instanceof MailServerError ? e.message : 'Ophalen lukte niet.' });
      } finally {
        setBusy(false);
      }
    },
    [ready, lijst, url, password, participants, settings, onParticipantsChange, onSettingsChange],
  );

  // Bij het openen van stap 2 meteen stil ophalen.
  useEffect(() => {
    void refresh(true);
    // enkel bij het openen, niet bij elke wijziging
  }, [ready, lijst]);

  const toggleOpen = async () => {
    if (!lijst || open === null) return;
    setBusy(true);
    try {
      setOpen((await setSignupOpen(url, password, lijst, !open)).open);
    } catch (e) {
      setMessage({ tone: 'warn', text: e instanceof MailServerError ? e.message : 'Dat lukte niet.' });
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Kopieer de link:', link);
    }
  };

  const share = () => void navigator.share?.({ title: settings.eventName, text: `Schrijf je in voor ${settings.eventName}:`, url: link });

  const signedUp = participants.filter((p) => p.signupId).length;

  return (
    <More label={`Of laat iedereen zich zelf inschrijven${signedUp ? ` (${signedUp} ingeschreven)` : ''}`} open={Boolean(lijst && ready)}>
      <p className="text-sm text-slate-600">
        Deel een link in de groepschat. Iedereen vult zelf naam en e-mailadres in, en verschijnt hier in de lijst. Werkt met je
        Google-script (zie <em>Per e-mail → Via je Gmail</em>).
      </p>

      {!ready ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Link van je Google-script</span>
              <input
                className={inputClass}
                placeholder="https://script.google.com/macros/s/.../exec"
                value={settings.googleScriptUrl}
                onChange={(e) => onSettingsChange({ ...settings, googleScriptUrl: e.target.value })}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Wachtwoord</span>
              <input type="password" autoComplete="current-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
          </div>
          {url && !looksLikeGoogleScriptUrl(url) && (
            <Notice tone="warn">Dit lijkt geen link van een Google-script. Die begint met https://script.google.com/macros/s/ en eindigt op /exec.</Notice>
          )}
          <p className="text-sm text-slate-600">
            Nog geen Google-script?{' '}
            <a href={DOCS} target="_blank" rel="noreferrer" className="underline">
              Bekijk de uitleg
            </a>{' '}
            (gratis, 5 minuten).
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {settings.theme !== 'gotcha' && (
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[var(--accent)]"
              checked={settings.askWishes ?? false}
              onChange={(e) => onSettingsChange({ ...settings, askWishes: e.target.checked })}
            />
            Vraag ook een verlanglijstje (optioneel)
          </label>
          )}

          <div>
            <span className="mb-1 block text-sm font-medium">Inschrijflink</span>
            <div className="flex gap-2">
              <input className={`${inputClass} text-slate-600`} value={link} readOnly onFocus={(e) => e.target.select()} aria-label="Inschrijflink" />
              <Button onClick={() => void copy()}>{copied ? '✔ Gekopieerd' : 'Kopieer'}</Button>
              {'share' in navigator && <Button onClick={share}>Delen</Button>}
            </div>
            <p className="mt-1 text-xs text-slate-500">De inschrijving sluit vanzelf zodra je de lootjes trekt.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => void refresh()} disabled={busy}>
              {busy ? 'Bezig...' : 'Inschrijvingen ophalen'}
            </Button>
            {open !== null && (
              <Button onClick={() => void toggleOpen()} disabled={busy}>
                {open ? 'Inschrijving sluiten' : 'Inschrijving heropenen'}
              </Button>
            )}
            {open === false && <span className="text-sm text-slate-600">De inschrijving is gesloten.</span>}
          </div>
        </div>
      )}

      {message && <Notice tone={message.tone === 'info' ? 'info' : message.tone}>{message.text}</Notice>}
    </More>
  );
}
