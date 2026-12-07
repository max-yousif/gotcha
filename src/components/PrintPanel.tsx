import { useState } from 'react';
import { PER_SHEET } from '../lib/cardLayout';
import type { Theme } from '../lib/themes';
import { usesQr, type CardType, type Flip } from '../lib/types';
import type { PrintJob } from './PrintArea';
import { Button, More, Notice, Tiles } from './ui';

interface Props {
  theme: Theme;
  total: number;
  withoutEmail: number;
  flip: Flip;
  onFlipChange: (f: Flip) => void;
  cardType: CardType;
  onCardTypeChange: (t: CardType) => void;
  onPrint: (job: PrintJob, onlyWithoutEmail: boolean) => void;
  playing: boolean;
  /** Start met "enkel wie geen e-mail heeft" (bv. als je vanuit e-mail hierheen komt). */
  defaultOnlyWithoutEmail: boolean;
}

const isLocal = () => ['localhost', '127.0.0.1', ''].includes(location.hostname);

export default function PrintPanel(props: Props) {
  const { theme, total, withoutEmail, flip, onFlipChange, cardType, onCardTypeChange, onPrint, playing } = props;
  const mixed = withoutEmail > 0 && withoutEmail < total;
  const [who, setWho] = useState<'all' | 'noEmail'>(props.defaultOnlyWithoutEmail && mixed ? 'noEmail' : 'all');
  const only = mixed && who === 'noEmail';
  const count = only ? withoutEmail : total;
  const sheets = Math.ceil(count / PER_SHEET);
  const duplex = cardType !== 'qr-front';

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-2 font-medium">Soort kaartje</legend>
        <Tiles
          name="cardType"
          value={cardType}
          onChange={onCardTypeChange}
          options={[
            { id: 'names', title: 'Naam op de achterkant', text: 'Klassiek kaartje. Dubbelzijdig afdrukken.' },
            { id: 'qr', title: 'QR-code op de achterkant', text: 'Scannen met een gsm toont de naam. Dubbelzijdig.' },
            { id: 'qr-front', title: 'QR-code op de voorkant', text: 'Naam en code samen op één kant. Enkelzijdig.' },
          ]}
        />
        {usesQr(cardType) && isLocal() && (
          <div className="mt-2">
            <Notice tone="warn">De QR-codes werken enkel als je afdrukt vanaf de online website.</Notice>
          </div>
        )}
      </fieldset>

      {mixed && (
        <fieldset>
          <legend className="mb-2 font-medium">Voor wie?</legend>
          <Tiles
            name="who"
            columns={2}
            value={who}
            onChange={setWho}
            options={[
              { id: 'noEmail', title: `Wie geen e-mail heeft (${withoutEmail})`, text: 'De anderen krijgen een mail.' },
              { id: 'all', title: `Iedereen (${total})`, text: 'Ook wie een e-mailadres heeft.' },
            ]}
          />
        </fieldset>
      )}

      <div className="rounded-xl bg-slate-50 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={() => onPrint('cards', only)} className="px-6 py-3 text-base">
            🖨️ Kaartjes afdrukken
          </Button>
          <span className="text-sm text-slate-600">
            {count} kaartjes op {sheets} {sheets === 1 ? 'vel' : 'vellen'}
          </span>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          Kies in het printvenster:{' '}
          {duplex ? (
            <>
              <strong>dubbelzijdig</strong> ({flip === 'long' ? 'lange' : 'korte'} zijde)
            </>
          ) : (
            <strong>enkelzijdig</strong>
          )}
          , schaal <strong>100%</strong> en <strong>geen kop- en voetteksten</strong>.
        </p>
      </div>

      {playing && (
        <p className="text-sm text-slate-600">
          {cardType === 'qr-front'
            ? `Op deze kaartjes staat nergens een ${theme.what}. Scan zelf enkel je eigen kaartje.`
            : 'In het afdrukvoorbeeld zie je nooit wie bij wie hoort. Laat de kaartjes door iemand anders knippen en uitdelen, of knip ze zonder ze om te draaien.'}
        </p>
      )}

      <More label="Meer opties">
        {duplex && (
          <div>
            <p className="mb-2 text-sm font-medium">Dubbelzijdig omdraaien langs</p>
            <Tiles
              name="flip"
              columns={2}
              value={flip}
              onChange={onFlipChange}
              options={[
                { id: 'long', title: 'Lange zijde', text: 'De standaard bij de meeste printers.' },
                { id: 'short', title: 'Korte zijde' },
              ]}
            />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {duplex && <Button onClick={() => onPrint('test', false)}>Testpagina afdrukken</Button>}
          <Button onClick={() => onPrint('handout', only)}>Uitdeellijst afdrukken</Button>
        </div>
        <p className="text-xs text-slate-500">
          {duplex && 'Testpagina: één vel met nummers; staat op elke achterkant hetzelfde nummer als op de voorkant, dan is alles goed. '}
          Uitdeellijst: per klas de namen om af te vinken, zonder {theme.what}.
        </p>
      </More>
    </div>
  );
}
