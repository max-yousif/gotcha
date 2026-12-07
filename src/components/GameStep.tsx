import { useState } from 'react';
import { shrinkImage } from '../lib/image';
import { THEMES } from '../lib/themes';
import type { Settings, ThemeId } from '../lib/types';
import { Button, inputClass, Notice, Section, Tiles } from './ui';

interface Props {
  settings: Settings;
  onChange: (s: Settings) => void;
}

/** Stap 1: welk spel, naam en boodschap. */
export default function GameStep({ settings, onChange }: Props) {
  const theme = THEMES[settings.theme];
  const [logoError, setLogoError] = useState<string | null>(null);

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    setLogoError(null);
    try {
      onChange({ ...settings, logo: await shrinkImage(file) });
    } catch (e) {
      setLogoError(e instanceof Error ? e.message : 'Deze afbeelding kon niet geopend worden.');
    }
  };

  const selectTheme = (id: ThemeId) => {
    const old = THEMES[settings.theme];
    const next = THEMES[id];
    onChange({
      ...settings,
      theme: id,
      // Enkel overschrijven als de organisator de standaardtekst niet aanpaste.
      eventName: settings.eventName === old.defaultEventName ? next.defaultEventName : settings.eventName,
      rules: settings.rules === old.defaultRules ? next.defaultRules : settings.rules,
    });
  };

  return (
    <Section>
      <div className="space-y-6">
        <fieldset>
          <legend className="mb-2 font-medium">Welk spel?</legend>
          <Tiles
            name="theme"
            value={settings.theme}
            onChange={selectTheme}
            options={Object.values(THEMES).map((t) => ({
              id: t.id,
              title: (
                <>
                  <span className="mr-1 text-xl">{t.emoji}</span> {t.label}
                </>
              ),
              text: t.tagline,
            }))}
          />
        </fieldset>

        <label className="block">
          <span className="mb-1 block font-medium">Naam</span>
          <input
            className={inputClass}
            value={settings.eventName}
            onChange={(e) => onChange({ ...settings, eventName: e.target.value })}
            placeholder={`bv. ${theme.label} 2026`}
          />
        </label>

        <label className="block">
          <span className="mb-1 block font-medium">
            Boodschap voor iedereen <span className="font-normal text-slate-500">(optioneel)</span>
          </span>
          <textarea
            className={`${inputClass} min-h-20`}
            value={settings.rules}
            maxLength={250}
            placeholder={theme.rulesPlaceholder}
            onChange={(e) => onChange({ ...settings, rules: e.target.value })}
          />
          <span className="mt-1 flex justify-between gap-3 text-xs text-slate-500">
            <span>Spelregels, budget, datum... Staat op de kaartjes en verschijnt bij de naam.</span>
            <span className="shrink-0">{settings.rules.length}/250</span>
          </span>
        </label>

        <div>
          <span className="mb-1 block font-medium">
            Logo of afbeelding op de kaartjes <span className="font-normal text-slate-500">(optioneel)</span>
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {settings.logo && <img src={settings.logo} alt="Gekozen logo" className="h-12 w-12 rounded border border-slate-200 object-contain" />}
            <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50">
              {settings.logo ? 'Andere afbeelding' : 'Afbeelding kiezen'}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  void pickLogo(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            {settings.logo && (
              <Button variant="ghost" onClick={() => onChange({ ...settings, logo: undefined })}>
                Verwijderen
              </Button>
            )}
          </div>
          <span className="mt-1 block text-xs text-slate-500">Bv. het schoollogo. Komt klein rechtsboven op elk kaartje.</span>
          {logoError && (
            <div className="mt-2">
              <Notice tone="warn">{logoError}</Notice>
            </div>
          )}
        </div>

        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 accent-[var(--accent)]"
            checked={settings.playing}
            onChange={(e) => onChange({ ...settings, playing: e.target.checked })}
          />
          <span>
            <span className="font-medium">Ik doe zelf ook mee</span>
            <span className="block text-sm text-slate-600">
              {settings.playing
                ? 'De website toont nooit wie wie heeft, ook niet aan jou. Je krijgt je naam zoals iedereen.'
                : 'Je doet niet mee, dus je mag na het trekken het volledige overzicht zien.'}
            </span>
          </span>
        </label>
      </div>
    </Section>
  );
}
