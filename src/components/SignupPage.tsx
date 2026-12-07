import { useEffect, useState, type FormEvent } from 'react';
import { MailServerError } from '../lib/mail';
import { isValidEmail, WISH_MAX } from '../lib/participants';
import { readSignupLink, signupIsOpen, submitSignup } from '../lib/signup';
import { THEMES } from '../lib/themes';
import { Button, inputClass, Notice } from './ui';

interface Saved {
  id: string;
  name: string;
  email: string;
  wish: string;
}

const key = (lijst: string) => `gotcha.signup.${lijst}`;

function loadSaved(lijst: string): Saved | null {
  try {
    const raw = localStorage.getItem(key(lijst));
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

/** Wat een deelnemer ziet als hij de inschrijflink opent. */
export default function SignupPage({ token }: { token: string }) {
  const link = readSignupLink(token);
  const theme = THEMES[link?.th ?? 'santa'] ?? THEMES.santa;
  const askWish = link?.w === 1;
  const saved = link ? loadSaved(link.l) : null;

  const [open, setOpen] = useState<boolean | null>(null);
  const [name, setName] = useState(saved?.name ?? '');
  const [email, setEmail] = useState(saved?.email ?? '');
  const [wish, setWish] = useState(saved?.wish ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Saved | null>(saved);
  const [editing, setEditing] = useState(!saved);

  useEffect(() => {
    document.documentElement.dataset.theme = theme.id;
    if (!link) return;
    signupIsOpen(link)
      .then(setOpen)
      .catch(() => setOpen(true)); // bij twijfel het formulier tonen; het script controleert toch
  }, [token]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!link) return;
    setBusy(true);
    setError(null);
    try {
      const person = { name: name.trim(), email: email.trim(), wish: askWish ? wish.trim() : '' };
      const { id } = await submitSignup(link, { ...(done ? { id: done.id } : {}), ...person });
      const next = { id, ...person };
      try {
        localStorage.setItem(key(link.l), JSON.stringify(next));
      } catch {
        // niet erg: dan kan je later niet wijzigen vanop dit toestel
      }
      setDone(next);
      setEditing(false);
    } catch (err) {
      setError(err instanceof MailServerError ? err.message : 'Inschrijven lukte niet. Probeer het straks opnieuw.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
        {!link ? (
          <div className="text-center">
            <div className="text-4xl">🤔</div>
            <h1 className="mt-3 text-xl font-semibold">Deze inschrijflink werkt niet</h1>
            <p className="mt-2 text-slate-600">Vraag de organisator om de link opnieuw te sturen.</p>
          </div>
        ) : (
          <>
            <div className="text-center">
              <div className="text-5xl">{theme.emoji}</div>
              <h1 className="mt-2 text-2xl font-bold">{link.e || theme.label}</h1>
              <p className="mt-1 text-slate-600">{theme.tagline}</p>
            </div>

            {!editing && done ? (
              <div className="mt-6 space-y-4 text-center">
                <Notice tone="ok">
                  ✔ <strong>{done.name}</strong>, je bent ingeschreven!
                </Notice>
                <p className="text-sm text-slate-600">
                  Na de trekking krijg je op <strong>{done.email}</strong> een mail met je {theme.what}.
                  {askWish && done.wish && ' Je verlanglijstje gaat mee naar wie jou trekt.'}
                </p>
                {open !== false && (
                  <Button variant="ghost" onClick={() => setEditing(true)}>
                    Mijn inschrijving wijzigen
                  </Button>
                )}
              </div>
            ) : open === false ? (
              <div className="mt-6">
                <Notice tone="warn">De inschrijving is gesloten. Vraag het aan de organisator.</Notice>
              </div>
            ) : (
              <form onSubmit={submit} className="mt-6 space-y-4">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">Je naam</span>
                  <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={100} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium">Je e-mailadres</span>
                  <input
                    type="email"
                    className={inputClass}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                  />
                  <span className="mt-1 block text-xs text-slate-500">Hierop krijg je na de trekking je {theme.what}.</span>
                </label>
                {askWish && (
                  <label className="block">
                    <span className="mb-1 block text-sm font-medium">
                      Je verlanglijstje <span className="font-normal text-slate-500">(optioneel)</span>
                    </span>
                    <textarea
                      className={`${inputClass} min-h-20`}
                      value={wish}
                      maxLength={WISH_MAX}
                      onChange={(e) => setWish(e.target.value)}
                      placeholder="bv. een boek, chocolade, iets voor in de keuken"
                    />
                    <span className="mt-1 block text-xs text-slate-500">Dit krijgt enkel te zien wie jou trekt.</span>
                  </label>
                )}
                {error && <Notice tone="warn">{error}</Notice>}
                <Button type="submit" variant="primary" className="w-full py-3 text-base" disabled={busy || !name.trim() || !isValidEmail(email)}>
                  {busy ? 'Bezig...' : done ? 'Wijziging opslaan' : 'Inschrijven'}
                </Button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
