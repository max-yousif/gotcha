# Mails versturen via je eigen Gmail

Met een klein Google-script verstuurt de website met één klik iedereen een mail vanuit je
eigen Gmail. Gratis, ongeveer 5 minuten, enkel een Google-account nodig. Geen Brevo,
geen Cloudflare, geen sleutels.

**Blijf je blind?** Ja. De mail bevat enkel een geheime link, nooit de naam van het
doelwit. De mails staan wel in je map *Verzonden*, maar daar zie je niet wie wie heeft.
Klik de links zelf niet aan.

## 1. Het script aanmaken

1. Ga naar [script.google.com](https://script.google.com) en log in met je Google-account.
2. Klik op **Nieuw project**. Klik bovenaan op *Naamloos project* en noem het `Gotcha-mail`.
3. Open in een nieuw tabblad
   [de code van het script](https://raw.githubusercontent.com/max-yousif/gotcha/main/google/Code.gs),
   selecteer alles (Ctrl+A, op een Mac Cmd+A) en kopieer (Ctrl+C).
4. Ga terug naar het script, selecteer de voorbeeldcode (`function myFunction() ...`) en plak
   jouw code erover (Ctrl+V).
5. Zoek bovenaan de regel `const WACHTWOORD = 'verander-dit';` en vervang `verander-dit`
   door een zelfgekozen wachtwoord, bv. `const WACHTWOORD = 'pannenkoek42';`.
   De aanhalingstekens blijven staan.
6. Klik op het **diskette-icoon** (Opslaan) of druk Ctrl+S.

## 2. Publiceren als web-app

1. Klik rechtsboven op **Implementeren** → **Nieuwe implementatie**.
2. Klik naast *Type selecteren* op het **tandwiel** → **Web-app**.
3. Vul in:
   - *Beschrijving*: `Gotcha`
   - *Uitvoeren als*: **Ik** (je eigen e-mailadres)
   - *Wie heeft toegang*: **Iedereen**
4. Klik op **Implementeren**.
5. Klik op **Toegang autoriseren** en kies je Google-account.
6. Google toont **"Google heeft deze app niet geverifieerd"**. Dat is normaal: het is je eigen
   script. Klik op **Geavanceerd** → **Ga naar Gotcha-mail (onveilig)**.
7. Vink aan dat het script e-mails mag versturen (of *Alles selecteren*) en klik op
   **Doorgaan** of **Toestaan**.
8. Kopieer de **URL van de web-app**. Die begint met `https://script.google.com/macros/s/`
   en eindigt op `/exec`.

## 3. Controleren

Plak de URL in je browser. Je ziet:
- `"ok":true, "Het Gotcha-script werkt. Je kan vandaag nog 100 mails versturen."` → klaar;
- `"ok":false, ... kies eerst een wachtwoord ...` → doe stap 1.5 en daarna "Wachtwoord
  wijzigen" hieronder.

## 4. Op de website

Ga naar [de website](https://max-yousif.github.io/gotcha/), maak de trekking en kies bij
**stap 5 "E-mail versturen"** voor **Via je eigen Gmail**. Vul in:
- *Link van je Google-script*: de URL uit stap 2.8,
- *Wachtwoord uit het script*: het wachtwoord uit stap 1.5.

Stuur eerst een **testmail** naar jezelf en klik in die testmail wel op de knop: het
doelwit is verzonnen ("Voorbeeld Doelwit"). Werkt dat, verstuur dan naar iedereen.

## Goed om te weten

- Gmail laat ongeveer **100 mails per dag** toe via een script. Voor een groep vrienden is
  dat ruim genoeg.
- De afzender is je eigen Gmail-adres; als naam staat de naam van het spel.
- Het script kan enkel mails sturen met een link naar de Gotcha-website, en enkel met het
  juiste wachtwoord. Niemand kan het gebruiken om andere mails uit jouw naam te sturen.
- Het script bewaart niets.

## Wachtwoord wijzigen of nieuwe versie van het script

1. Pas de code aan (bv. het wachtwoord) en sla op.
2. **Implementeren** → **Implementaties beheren** → het **potlood** (bewerken).
3. Kies bij *Versie* **Nieuwe versie** en klik op **Implementeren**.

De URL blijft dezelfde.

## Stoppen

Ga naar [script.google.com](https://script.google.com), open `Gotcha-mail` →
**Implementeren** → **Implementaties beheren** → **Archiveren**. Of verwijder het project.
