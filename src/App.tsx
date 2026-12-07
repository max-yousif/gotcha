import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import BackupDialog from './components/BackupDialog';
import BackupPage from './components/BackupPage';
import DistributeStep from './components/DistributeStep';
import GameStep from './components/GameStep';
import ParticipantsStep from './components/ParticipantsStep';
import PrintArea, { type CardData, type PrintJob, type PrintRequest } from './components/PrintArea';
import RevealPage from './components/RevealPage';
import { ConfirmProvider, useConfirm } from './components/confirm';
import { Button } from './components/ui';
import { ImpossibleDrawError } from './lib/chain';
import { downloadOverview } from './lib/importFile';
import { cardsFromDraw, makeQrUrls } from './lib/printing';
import { drawWithRules, NO_RULES, rulesKey } from './lib/rules';
import type { BackupContent } from './lib/sealedBackup';
import * as storage from './lib/storage';
import { THEMES } from './lib/themes';
import { REVEAL_PREFIX } from './lib/token';
import { loadPassword } from './lib/password';
import { clearSignups, setSignupOpen, SIGNUP_PREFIX } from './lib/signup';
import SignupPage from './components/SignupPage';
import { usesQr, type CardType, type Draw, type DrawRules, type Participant, type Settings } from './lib/types';

const defaultSettings: Settings = {
  theme: 'gotcha',
  eventName: THEMES.gotcha.defaultEventName,
  rules: THEMES.gotcha.defaultRules,
  playing: true,
  cardType: 'names',
  flip: 'long',
  mailMethod: 'google',
  googleScriptUrl: '',
  mailServer: '',
};

/** De trekking hoort bij precies deze deelnemers en regels (namen aanpassen mag wel). */
function drawMatches(draw: Draw | null, participants: Participant[], rules: DrawRules): boolean {
  if (!draw || draw.order.length !== participants.length) return false;
  const ids = new Set(participants.map((p) => p.id));
  if (!draw.order.every((id) => ids.has(id))) return false;
  return (draw.rulesKey ?? rulesKey(NO_RULES, participants)) === rulesKey(rules, participants);
}

type Step = 1 | 2 | 3;
const STEPS: { n: Step; label: string }[] = [
  { n: 1, label: 'Spel' },
  { n: 2, label: 'Deelnemers' },
  { n: 3, label: 'Verdelen' },
];

function loadStep(): Step {
  try {
    const n = Number(localStorage.getItem('gotcha.step'));
    return n === 2 || n === 3 ? n : 1;
  } catch {
    return 1;
  }
}

/** Het installatievenster van de browser (Chrome, Edge, Android). */
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

function useInstallPrompt(): (() => void) | null {
  const [event, setEvent] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallPrompt);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);
  return event
    ? () => {
        void event.prompt();
        setEvent(null);
      }
    : null;
}

function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

export default function App() {
  return (
    <ConfirmProvider>
      <Wizard />
    </ConfirmProvider>
  );
}

function Wizard() {
  const confirm = useConfirm();
  const install = useInstallPrompt();
  const hash = useHash();
  const [participants, setParticipants] = useState<Participant[]>(storage.loadParticipants);
  const [settings, setSettings] = useState<Settings>(() => ({ ...defaultSettings, ...storage.loadSettings() }));
  const [rules, setRules] = useState<DrawRules>(() => ({ ...NO_RULES, ...storage.loadRules() }));
  const [draw, setDraw] = useState<Draw | null>(null);
  const [drawError, setDrawError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>(loadStep);
  const [printRequest, setPrintRequest] = useState<PrintRequest | null>(null);
  const [backupOpen, setBackupOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);

  useEffect(() => {
    storage.loadDraw().then((d) => d && setDraw(d));
  }, []);
  useEffect(() => storage.saveParticipants(participants), [participants]);
  useEffect(() => storage.saveSettings(settings), [settings]);
  useEffect(() => storage.saveRules(rules), [rules]);
  useEffect(() => {
    try {
      localStorage.setItem('gotcha.step', String(step));
    } catch {
      // geen opslag: dan start je gewoon bij stap 1
    }
  }, [step]);
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme, hash]);

  const drawValid = drawMatches(draw, participants, rules);
  const theme = THEMES[settings.theme];
  const cards = useMemo<CardData[]>(() => (draw && drawValid ? cardsFromDraw(draw, participants) : []), [draw, drawValid, participants]);
  const canDistribute = participants.length >= 2;

  const go = (n: Step) => {
    setStep(n);
    window.scrollTo({ top: 0 });
  };

  const print = async (request: PrintRequest) => {
    setPreparing(true);
    try {
      const qrUrls =
        request.job === 'cards' && usesQr(request.cardType)
          ? await makeQrUrls(request.cards, request.eventName, request.theme.id)
          : undefined;
      flushSync(() => setPrintRequest({ ...request, qrUrls }));
    } finally {
      setPreparing(false);
    }
    window.print();
  };

  const printJob = (job: PrintJob, onlyWithoutEmail: boolean) =>
    void print({
      job,
      cards: onlyWithoutEmail ? cards.filter((c) => !c.player.email.trim()) : cards,
      participants: onlyWithoutEmail ? participants.filter((p) => !p.email.trim()) : participants,
      theme,
      eventName: settings.eventName || theme.defaultEventName,
      rules: settings.rules,
      flip: settings.flip,
      cardType: settings.cardType,
      logo: settings.logo,
    });

  const makeDraw = () => {
    try {
      const next: Draw = {
        order: drawWithRules(participants, rules),
        createdAt: new Date().toISOString(),
        rulesKey: rulesKey(rules, participants),
      };
      setDrawError(null);
      setDraw(next);
      void storage.saveDraw(next);
      // Inschrijving sluiten: wie zich nu nog inschrijft, zit niet in de trekking.
      if (settings.signupList && settings.googleScriptUrl && loadPassword()) {
        setSignupOpen(settings.googleScriptUrl, loadPassword(), settings.signupList, false).catch(() => {});
      }
    } catch (e) {
      if (!(e instanceof ImpossibleDrawError)) throw e;
      setDrawError(e.message);
    }
  };

  /** Van stap 2 naar 3: trekken als dat nog niet gebeurde. */
  const toDistribute = () => {
    if (!draw) makeDraw();
    go(3);
  };

  const exportOverview = () => {
    if (!draw) return;
    const order = new Map(draw.order.map((id, i) => [id, i]));
    const rows = [...cards].sort((a, b) => order.get(a.player.id)! - order.get(b.player.id)!);
    void downloadOverview(`${settings.eventName || 'gotcha'} overzicht.xlsx`, rows);
  };

  const newGame = async () => {
    const ok = await confirm('Een nieuw spel starten? Alle deelnemers en de huidige trekking worden gewist van deze computer.', {
      confirmLabel: 'Nieuw spel',
      danger: true,
    });
    if (!ok) return;
    // Inschrijvingen van het vorige spel opruimen in het Google-script (als dat lukt).
    if (settings.signupList && settings.googleScriptUrl && loadPassword()) {
      clearSignups(settings.googleScriptUrl, loadPassword(), settings.signupList).catch(() => {});
    }
    storage.clearAll();
    setParticipants([]);
    setRules(NO_RULES);
    setDrawError(null);
    setSettings({ ...defaultSettings, mailMethod: settings.mailMethod, googleScriptUrl: settings.googleScriptUrl, mailServer: settings.mailServer });
    setDraw(null);
    go(1);
  };

  const restore = (content: BackupContent) => {
    setParticipants(content.participants);
    setRules({ ...NO_RULES, ...content.rules });
    setSettings({ ...defaultSettings, ...content.settings });
    setDraw(content.draw);
    void storage.saveDraw(content.draw);
    setStep(3);
    location.hash = '#/';
  };

  const printFromBackup = (card: CardData, content: BackupContent, cardType: CardType) => {
    const t = THEMES[content.settings.theme];
    void print({
      job: 'cards',
      cards: [card],
      participants: [card.player],
      theme: t,
      eventName: content.settings.eventName || t.defaultEventName,
      rules: content.settings.rules,
      flip: content.settings.flip ?? 'long',
      cardType,
      logo: content.settings.logo,
    });
  };

  if (hash.startsWith(REVEAL_PREFIX)) {
    return <RevealPage token={hash.slice(REVEAL_PREFIX.length)} />;
  }
  if (hash.startsWith(SIGNUP_PREFIX)) {
    return <SignupPage token={hash.slice(SIGNUP_PREFIX.length)} />;
  }

  return (
    <>
      {hash === '#/back-up' ? (
        <BackupPage onPrintCard={printFromBackup} onRestore={restore} />
      ) : (
        <div className="app mx-auto max-w-3xl px-4 py-6 sm:py-10">
          <header className="mb-6 flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {theme.emoji} {settings.eventName || theme.label}
              </h1>
              <p className="mt-1 text-slate-600">{theme.tagline}</p>
            </div>
            <Button variant="ghost" onClick={() => void newGame()} className="shrink-0">
              Nieuw spel
            </Button>
          </header>

          <nav aria-label="Stappen" className="mb-5">
            <ol className="flex gap-2 sm:grid sm:grid-cols-3">
              {STEPS.map((s) => {
                const enabled = s.n < 3 || canDistribute;
                const current = s.n === step;
                const done = s.n < step;
                return (
                  <li key={s.n} className={current ? 'min-w-0 flex-1' : ''}>
                    <button
                      type="button"
                      onClick={() => (s.n === 3 ? toDistribute() : go(s.n))}
                      disabled={!enabled}
                      aria-current={current ? 'step' : undefined}
                      className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        current ? 'bg-[var(--accent)] text-white' : 'bg-white text-slate-700 shadow-sm hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${
                          current ? 'bg-white/25' : done ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100'
                        }`}
                      >
                        {done ? '✓' : s.n}
                      </span>
                      <span className={`truncate ${current ? '' : 'hidden sm:inline'}`}>{s.label}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          <main className="space-y-5">
            {step === 1 && <GameStep settings={settings} onChange={setSettings} />}
            {step === 2 && (
              <ParticipantsStep
                participants={participants}
                onChange={setParticipants}
                playing={settings.playing}
                rules={rules}
                onRulesChange={setRules}
                wishes={settings.theme !== 'gotcha'}
                settings={settings}
                onSettingsChange={setSettings}
              />
            )}
            {step === 3 && (
              <DistributeStep
                participants={participants}
                cards={cards}
                draw={draw}
                drawValid={drawValid}
                drawError={drawError}
                settings={settings}
                onSettingsChange={setSettings}
                onDraw={makeDraw}
                onPrint={printJob}
                onBackup={() => setBackupOpen(true)}
                onExport={exportOverview}
              />
            )}

            <div className="flex items-center justify-between gap-3">
              {step > 1 ? (
                <Button onClick={() => go((step - 1) as Step)}>← Terug</Button>
              ) : (
                <span />
              )}
              {step === 1 && (
                <Button variant="primary" onClick={() => go(2)} className="px-6 py-3 text-base">
                  Volgende: deelnemers →
                </Button>
              )}
              {step === 2 && (
                <Button variant="primary" onClick={toDistribute} disabled={!canDistribute} className="px-6 py-3 text-base">
                  {draw ? 'Volgende: verdelen →' : '🎲 Lootjes trekken →'}
                </Button>
              )}
            </div>
          </main>

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs text-slate-500">
            <span>Alles blijft op deze computer. Er wordt niets doorgestuurd, behalve de mails die je zelf verstuurt.</span>
            <span className="flex flex-wrap items-center gap-4">
              {install && (
                <button type="button" className="underline" onClick={install}>
                  📲 Installeer als app
                </button>
              )}
              <a href="#/back-up" className="underline">
                Back-up openen
              </a>
            </span>
          </footer>

          {backupOpen && draw && <BackupDialog content={{ settings, participants, draw, rules }} onClose={() => setBackupOpen(false)} />}
        </div>
      )}

      {preparing && (
        <div className="app fixed inset-x-0 bottom-4 mx-auto w-fit toast rounded-full px-4 py-2 text-sm shadow-lg">
          QR-codes worden gemaakt...
        </div>
      )}

      <PrintArea request={printRequest} />
    </>
  );
}
