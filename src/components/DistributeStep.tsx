import { useState } from 'react';
import { displayName } from '../lib/participants';
import { THEMES } from '../lib/themes';
import type { Delivery, Draw, Participant, Settings } from '../lib/types';
import EmailPanel from './EmailPanel';
import type { CardData, PrintJob } from './PrintArea';
import { useConfirm } from './confirm';
import PrintPanel from './PrintPanel';
import { Button, Notice, Section, Tiles } from './ui';

interface Props {
  participants: Participant[];
  cards: CardData[];
  draw: Draw | null;
  drawValid: boolean;
  /** Uitleg als de regels het trekken onmogelijk maken. */
  drawError: string | null;
  settings: Settings;
  onSettingsChange: (s: Settings) => void;
  onDraw: () => void;
  onPrint: (job: PrintJob, onlyWithoutEmail: boolean) => void;
  onBackup: () => void;
  onExport: () => void;
}

/** Stap 3: lootjes trekken en verdelen (kaartjes of e-mail). */
export default function DistributeStep(props: Props) {
  const { participants, cards, draw, drawValid, drawError, settings, onSettingsChange, onDraw, onPrint, onBackup, onExport } = props;
  const theme = THEMES[settings.theme];
  const [overview, setOverview] = useState(false);
  const [printFromEmail, setPrintFromEmail] = useState(false);
  const confirm = useConfirm();

  const withEmail = participants.filter((p) => p.email.trim()).length;
  const delivery: Delivery = settings.delivery ?? (withEmail > 0 ? 'email' : 'cards');
  const setDelivery = (d: Delivery) => onSettingsChange({ ...settings, delivery: d });

  const redraw = async () => {
    if (await confirm('Opnieuw trekken? Wie al een kaartje of mail kreeg, heeft dan een naam die niet meer klopt.', { confirmLabel: 'Opnieuw trekken', danger: true })) {
      setOverview(false);
      onDraw();
    }
  };

  if (!draw || !drawValid) {
    return (
      <Section>
        <div className="space-y-4">
          {drawError ? (
            <Notice tone="warn">
              <strong>Dat lukt niet met deze regels.</strong> {drawError} De regels pas je aan bij stap 2, onder "Wie mag wie niet
              trekken?".
            </Notice>
          ) : (
            draw && (
              <Notice tone="warn">
                Je hebt de deelnemers of de regels gewijzigd na het trekken. Trek opnieuw. Heb je al kaartjes of mails verdeeld, dan zijn
                die niet meer geldig.
              </Notice>
            )
          )}
          <Button variant="primary" onClick={onDraw} disabled={participants.length < 2} className="px-6 py-3 text-base">
            🎲 Lootjes trekken
          </Button>
          {participants.length < 2 && <p className="text-sm text-slate-600">Voeg eerst minstens 2 deelnemers toe.</p>}
        </div>
      </Section>
    );
  }

  const byId = new Map(participants.map((p) => [p.id, p]));

  return (
    <div className="space-y-5">
      <Section>
        <p className="text-emerald-800">
          ✔ Lootjes getrokken voor <strong>{draw.order.length} deelnemers</strong>.
          {settings.playing && ' Niemand, ook jij niet, kan zien wie wie heeft.'}
        </p>
        {participants.length === 2 && <p className="mt-1 text-sm text-slate-600">Met 2 deelnemers krijgen jullie gewoon elkaar.</p>}
        <div className="mt-2 flex flex-wrap gap-x-4">
          <Button variant="ghost" onClick={() => void redraw()}>
            Opnieuw trekken
          </Button>
          <Button variant="ghost" onClick={onBackup}>
            Back-up maken
          </Button>
          {!settings.playing && (
            <>
              <Button variant="ghost" onClick={() => setOverview(!overview)}>
                {overview ? 'Overzicht verbergen' : 'Overzicht tonen'}
              </Button>
              <Button variant="ghost" onClick={onExport}>
                Download als Excel
              </Button>
            </>
          )}
        </div>
        {!settings.playing && overview && (
          <ol className="mt-3 columns-1 gap-6 text-sm sm:columns-2">
            {draw.order.map((id, i) => (
              <li key={id} className="break-inside-avoid py-0.5">
                {displayName(byId.get(id)!)} <span className="text-slate-400">→</span>{' '}
                {displayName(byId.get(draw.order[(i + 1) % draw.order.length])!)}
              </li>
            ))}
          </ol>
        )}
      </Section>

      <Section title={`Hoe krijgt iedereen zijn ${theme.what}?`}>
        <div className="space-y-5">
          <Tiles
            name="delivery"
            columns={2}
            value={delivery}
            onChange={(d) => {
              setPrintFromEmail(false);
              setDelivery(d);
            }}
            options={[
              { id: 'cards', title: '🖨️ Kaartjes afdrukken', text: 'Op papier, om uit te delen.' },
              {
                id: 'email',
                title: '✉️ Per e-mail',
                text: withEmail === 0 ? 'Nog niemand heeft een e-mailadres.' : `${withEmail} van ${participants.length} hebben een e-mailadres.`,
              },
            ]}
          />

          {delivery === 'cards' ? (
            <PrintPanel
              key={String(printFromEmail)}
              theme={theme}
              total={cards.length}
              withoutEmail={cards.filter((c) => !c.player.email.trim()).length}
              flip={settings.flip}
              onFlipChange={(flip) => onSettingsChange({ ...settings, flip })}
              cardType={settings.cardType}
              onCardTypeChange={(cardType) => onSettingsChange({ ...settings, cardType })}
              onPrint={onPrint}
              playing={settings.playing}
              defaultOnlyWithoutEmail={printFromEmail || withEmail > 0}
            />
          ) : (
            <EmailPanel
              cards={cards}
              draw={draw}
              settings={settings}
              onSettingsChange={onSettingsChange}
              onPrintForOthers={() => {
                setPrintFromEmail(true);
                setDelivery('cards');
              }}
            />
          )}
        </div>
      </Section>
    </div>
  );
}
