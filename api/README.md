# E-mailserver instellen (Brevo + Cloudflare)

Met deze kleine server verstuurt de website zelf de e-mails met ieders doelwit. Jij als
organisator ziet de inhoud nooit. Je doet dit **één keer**; reken op ongeveer 15 minuten.
Je hebt niets te installeren: alles gebeurt in je browser.

Je hebt nodig:
- een gratis **Brevo**-account (300 mails per dag gratis),
- een gratis **Cloudflare**-account (geen domeinnaam nodig).

## 1. Brevo: afzender en sleutel

1. Maak een account op [brevo.com](https://www.brevo.com).
2. Ga naar [Senders](https://app.brevo.com/senders) → *Add a sender*. Vul je naam en
   e-mailadres in en klik op de bevestigingslink in de mail die je krijgt.
3. Ga naar [API Keys](https://app.brevo.com/settings/keys/api) →
   *Generate a new API key*, naam bv. `gotcha`. Kopieer de sleutel (begint met `xkeysib-`)
   en bewaar hem even in een notitie. Brevo toont hem maar één keer. Zet hem nergens
   online en stuur hem aan niemand.
4. Laat bij *Security* → *Authorized IPs* de blokkering **uit** (Deactivated): de
   e-mailserver verstuurt niet altijd vanaf hetzelfde adres.

## 2. Cloudflare: de e-mailserver aanmaken

1. Maak een account op [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up)
   en bevestig je e-mailadres.
2. Kies links **Workers & Pages** (soms onder *Compute*) → **Create** → **Create Worker**
   (of *Start with Hello World!*).
3. Geef als naam `gotcha-mail` en klik op **Deploy**.
4. Klik op **Edit code**. Je ziet een bestand `worker.js` met voorbeeldcode.
5. Open in een nieuw tabblad
   [de code van de e-mailserver](https://raw.githubusercontent.com/max-yousif/gotcha/main/api/gotcha-mail-worker.js),
   selecteer alles (Ctrl+A, op een Mac Cmd+A) en kopieer (Ctrl+C).
6. Ga terug naar Cloudflare, selecteer alle voorbeeldcode in `worker.js`, plak jouw code
   erover (Ctrl+V) en klik rechtsboven op **Deploy**.

## 3. Cloudflare: de instellingen invullen

Ga terug naar je Worker `gotcha-mail` → **Settings** → **Variables and Secrets** →
**Add**. Voeg deze vier toe, en klik daarna op **Deploy** (of *Save*):

| Type   | Naam                 | Waarde                                                    |
|--------|----------------------|-----------------------------------------------------------|
| Secret | `BREVO_API_KEY`      | de sleutel uit stap 1.3                                   |
| Text   | `SENDER_EMAIL`       | je bevestigde afzenderadres uit stap 1.2                  |
| Secret | `ORGANIZER_PASSWORD` | een zelfgekozen wachtwoord om te mogen versturen          |
| Text   | `ALLOWED_ORIGIN`     | `https://max-yousif.github.io` (zonder `/` op het einde)  |

Optioneel: `SENDER_NAME` (Text) is de naam die ontvangers als afzender zien. Leeg laten =
de naam van het spel.

Het organisatorwachtwoord is **niet** je Brevo-wachtwoord: kies een nieuw. Je typt het
straks op de website bij het versturen.

## 4. Controleren

Bovenaan je Worker staat het adres, bv. `https://gotcha-mail.jouwnaam.workers.dev`.
Open dat adres in je browser. Je ziet:

- `"ok":true, "De Gotcha-e-mailserver werkt en is volledig ingesteld."` → klaar;
- `"ok":false, ... ontbreken nog: ...` → vul de genoemde instellingen aan (stap 3).

## 5. Op de website

Ga naar [de website](https://max-yousif.github.io/gotcha/), maak de trekking en vul bij
**stap 3 (Verdelen)** → **Per e-mail** → **Via Brevo** in:
- *Adres van je e-mailserver*: het adres uit stap 4,
- *Organisatorwachtwoord*: het wachtwoord uit stap 3.

Stuur eerst een **testmail** naar jezelf (met een verzonnen doelwit) en kijk ook in je
spammap. Komt hij aan, verstuur dan naar iedereen.

## Beveiliging

- De Brevo-sleutel staat enkel als geheim bij Cloudflare, nooit in de website of op GitHub.
- Versturen kan alleen vanaf de ingestelde website **en** met het organisatorwachtwoord.
- Maximaal 50 e-mails per keer, altijd met het vaste spelbericht (geen vrije tekst), zodat
  niemand de server kan misbruiken om spam te sturen.
- De server bewaart niets: namen en adressen worden enkel gebruikt om te versturen.

## Wachtwoord of sleutel wijzigen

Worker → *Settings* → *Variables and Secrets* → de waarde aanpassen → *Deploy*.

## Nieuwe versie van de e-mailserver

Wordt de code van de e-mailserver ooit aangepast, herhaal dan stap 2.4 tot 2.6. Je
instellingen uit stap 3 blijven bewaard.

## Alternatief: via de terminal (voor wie Node.js heeft)

In deze map (`api/`):

```bash
npx wrangler login
npx wrangler secret put BREVO_API_KEY
npx wrangler secret put SENDER_EMAIL
npx wrangler secret put ORGANIZER_PASSWORD
npx wrangler deploy
```

`ALLOWED_ORIGIN` en `SENDER_NAME` staan dan in `wrangler.toml`.

Het bestand `gotcha-mail-worker.js` wordt gemaakt met `npm run build:worker` uit
`worker.ts` en `emailTemplate.ts`; pas het niet met de hand aan.
