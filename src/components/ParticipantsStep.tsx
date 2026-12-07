import { useEffect, useMemo, useState } from 'react';
import { findDuplicates, isValidEmail, newId, parsePastedList, WISH_MAX } from '../lib/participants';
import type { DrawRules, Participant, Settings } from '../lib/types';
import { useConfirm } from './confirm';
import ImportDialog from './ImportDialog';
import RulesEditor from './RulesEditor';
import SignupPanel from './SignupPanel';
import { Button, inputClass, Notice, Section } from './ui';

interface Props {
  participants: Participant[];
  onChange: (p: Participant[]) => void;
  playing: boolean;
  rules: DrawRules;
  onRulesChange: (r: DrawRules) => void;
  /** Verlanglijstjes aanbieden (Secret Santa / Valentine). */
  wishes: boolean;
  settings: Settings;
  onSettingsChange: (s: Settings) => void;
}

const cell =
  'w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 py-1.5 text-sm hover:border-slate-200 focus:border-[var(--accent)] focus:bg-white focus:outline-none';

/** Stap 2: namen toevoegen (typen, plakken of Excel) en de lijst nakijken. */
export default function ParticipantsStep({ participants, onChange, playing, rules, onRulesChange, wishes, settings, onSettingsChange }: Props) {
  const [text, setText] = useState('');
  const [added, setAdded] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [klasShown, setKlasShown] = useState(false);
  const [wishShown, setWishShown] = useState(false);
  const confirm = useConfirm();
  const [removed, setRemoved] = useState<{ person: Participant; index: number } | null>(null);

  // De melding "ongedaan maken" verdwijnt na 8 seconden.
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), 8000);
    return () => clearTimeout(t);
  }, [removed]);

  const remove = (p: Participant) => {
    setRemoved({ person: p, index: participants.indexOf(p) });
    onChange(participants.filter((x) => x.id !== p.id));
  };

  const undo = () => {
    if (!removed) return;
    const next = [...participants];
    next.splice(Math.min(removed.index, next.length), 0, removed.person);
    onChange(next);
    setRemoved(null);
  };

  const duplicates = useMemo(() => findDuplicates(participants), [participants]);
  const invalidEmails = participants.filter((p) => p.email.trim() && !isValidEmail(p.email)).length;
  const withEmail = participants.filter((p) => p.email.trim()).length;
  const showKlas = klasShown || participants.some((p) => p.klas.trim());
  const showWish = wishShown || participants.some((p) => p.wish?.trim());

  const addPeople = async (people: Omit<Participant, 'id'>[], mode: 'add' | 'replace' = 'add') => {
    if (
      mode === 'replace' &&
      !(await confirm(`De huidige ${participants.length} deelnemers vervangen door ${people.length} nieuwe?`, { confirmLabel: 'Vervangen', danger: true }))
    )
      return;
    const fresh = people.map((p) => ({ ...p, id: newId() }));
    onChange(mode === 'replace' ? fresh : [...participants, ...fresh]);
    setAdded(`${people.length} ${people.length === 1 ? 'persoon' : 'personen'} toegevoegd.`);
  };

  const addTyped = () => {
    const people = parsePastedList(text);
    if (people.length === 0) return;
    void addPeople(people);
    setText('');
  };

  const update = (id: string, field: keyof Omit<Participant, 'id'>, value: string) =>
    onChange(participants.map((p) => (p.id === id ? { ...p, [field]: value } : p)));

  return (
    <Section title="Wie doet mee?" aside={participants.length > 0 && `${participants.length} deelnemers · ${withEmail} met e-mail`}>
      <div className="space-y-3">
        <textarea
          className={`${inputClass} min-h-24`}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setAdded(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addTyped();
          }}
          placeholder={'Anna Peeters\nBert Claes, bert@gmail.com\nCharlotte Janssens, 5B'}
          aria-label="Namen toevoegen"
        />
        <p className="text-xs text-slate-500">
          Eén persoon per regel. E-mailadres en klas mogen erbij, gescheiden door een komma. Je kan ook een lijst uit Excel plakken.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={addTyped} disabled={!text.trim()}>
            Toevoegen
          </Button>
          <Button onClick={() => setImportOpen(true)}>📂 Excel-bestand openen</Button>
          {added && <span className="text-sm text-emerald-700">✔ {added}</span>}
        </div>
      </div>

      <div className="mt-4">
        <SignupPanel participants={participants} onParticipantsChange={onChange} settings={settings} onSettingsChange={onSettingsChange} />
      </div>

      {importOpen && (
        <ImportDialog
          onImport={(people, mode) => {
            void addPeople(people, mode);
            setImportOpen(false);
          }}
          onClose={() => setImportOpen(false)}
          hasParticipants={participants.length > 0}
        />
      )}

      {playing && participants.length > 0 && <p className="mt-4 text-sm text-slate-600">Je doet zelf mee: staat je eigen naam erbij?</p>}

      {(duplicates.size > 0 || invalidEmails > 0) && (
        <div className="mt-4 space-y-2">
          {duplicates.size > 0 && (
            <Notice tone="warn">Sommige namen staan er dubbel in (geel). Voeg een initiaal of klas toe, of verwijder er één.</Notice>
          )}
          {invalidEmails > 0 && <Notice tone="warn">{invalidEmails} e-mailadres(sen) kloppen niet (rood).</Notice>}
        </div>
      )}

      {participants.length > 0 && (
        <div className="mt-5">
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {participants.map((p, i) => {
              const badEmail = p.email.trim() !== '' && !isValidEmail(p.email);
              return (
                <li key={p.id} className={`flex items-start gap-1 px-2 py-1 ${duplicates.has(p.id) ? 'bg-amber-50' : ''}`}>
                  <div
                    className={`grid min-w-0 grow grid-cols-1 gap-x-1 ${
                      showKlas ? 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,2fr)]' : 'sm:grid-cols-2'
                    }`}
                  >
                    <input className={`${cell} font-medium`} value={p.name} onChange={(e) => update(p.id, 'name', e.target.value)} aria-label={`Naam ${i + 1}`} />
                    {showKlas && (
                      <input className={`${cell} hidden sm:block`} value={p.klas} placeholder="klas" onChange={(e) => update(p.id, 'klas', e.target.value)} aria-label={`Klas ${i + 1}`} />
                    )}
                    <input
                      className={`${cell} text-slate-600 ${badEmail ? 'bg-red-50 text-red-700' : ''}`}
                      value={p.email}
                      placeholder="e-mail (optioneel)"
                      onChange={(e) => update(p.id, 'email', e.target.value)}
                      aria-label={`E-mail ${i + 1}`}
                    />
                    {showWish && (
                      <input
                        className={`${cell} text-slate-600 sm:col-span-full`}
                        value={p.wish ?? ''}
                        maxLength={WISH_MAX}
                        placeholder="🎁 verlanglijstje (optioneel)"
                        onChange={(e) => update(p.id, 'wish', e.target.value)}
                        aria-label={`Verlanglijstje ${i + 1}`}
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    className="shrink-0 rounded-md px-2 py-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    onClick={() => remove(p)}
                    aria-label={`${p.name} verwijderen`}
                  >
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-2 flex flex-wrap justify-between gap-2">
            <span className="flex flex-wrap gap-x-4">
              {!showKlas && (
                <Button variant="ghost" onClick={() => setKlasShown(true)} className="hidden sm:inline-block">
                  + kolom klas
                </Button>
              )}
              {wishes && !showWish && (
                <Button variant="ghost" onClick={() => setWishShown(true)}>
                  + verlanglijstjes
                </Button>
              )}
            </span>
            <Button variant="ghost" onClick={async () => (await confirm(`Alle ${participants.length} deelnemers verwijderen?`, { confirmLabel: 'Alles verwijderen', danger: true })) && onChange([])}>
              Alles verwijderen
            </Button>
          </div>
          {removed && (
            <div className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit items-center gap-4 rounded-full bg-slate-900 px-5 py-2 text-sm text-white shadow-lg">
              {removed.person.name} verwijderd
              <button type="button" className="font-semibold underline" onClick={undo}>
                Ongedaan maken
              </button>
            </div>
          )}
          {participants.length >= 3 && (
            <div className="mt-4">
              <RulesEditor participants={participants} rules={rules} onChange={onRulesChange} />
            </div>
          )}
        </div>
      )}
    </Section>
  );
}
