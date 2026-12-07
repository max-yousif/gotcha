/**
 * Gotcha-mail: verstuurt de geheime links vanuit je eigen Gmail, en verzamelt
 * inschrijvingen (naam, e-mail, verlanglijstje) via de inschrijflink.
 *
 * De mails bevatten enkel een geheime link, nooit de naam van het doelwit. Ze komen in je
 * map "Verzonden" terecht, maar daar kan je niet aan zien wie wie heeft (klik de links
 * zelf niet aan). Uitleg: https://github.com/max-yousif/gotcha/blob/main/google/README.md
 */

// 1. Kies hier zelf een wachtwoord. Je typt het op de website bij het versturen.
const WACHTWOORD = 'verander-dit';

// Hieronder niets aanpassen.
const WEBSITE = 'https://max-yousif.github.io/gotcha/';
const MAX_PER_KEER = 50;
const VERSIE = 2;
const MAX_INSCHRIJVINGEN = 300;
const THEMAS = {
  gotcha: { emoji: '🔪', wat: 'doelwit', kleur: '#b91c1c' },
  santa: { emoji: '🎅', wat: 'geheime persoon', kleur: '#15803d' },
  valentine: { emoji: '💘', wat: 'geheime valentijn', kleur: '#be185d' },
};

function wachtwoordGekozen_() {
  return WACHTWOORD !== 'verander-dit' && WACHTWOORD.trim() !== '';
}

/**
 * Controle in de browser: werkt het script en is het wachtwoord gekozen?
 * Met ?lijst=...: is de inschrijving voor die lijst nog open?
 */
function doGet(e) {
  const lijst = e && e.parameter && e.parameter.lijst;
  if (lijst) {
    if (!geldigeLijst_(lijst)) return antwoord_({ error: 'Ongeldige inschrijflink.' });
    return antwoord_({ open: wachtwoordGekozen_() && !eigenschappen_().getProperty('dicht_' + lijst) });
  }
  const klaar = wachtwoordGekozen_();
  return antwoord_({
    ok: klaar,
    versie: VERSIE,
    bericht: klaar
      ? 'Het Gotcha-script werkt. Je kan vandaag nog ' + MailApp.getRemainingDailyQuota() + ' mails versturen.'
      : 'Het script werkt, maar kies eerst een wachtwoord bovenaan het script (WACHTWOORD) en maak een nieuwe versie.',
  });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return antwoord_({ error: 'Ongeldige aanvraag.' });
  }
  const actie = req && req.action;
  // Inschrijven kan iedereen met de link; al de rest vraagt het wachtwoord.
  if (actie === 'inschrijven') return antwoord_(inschrijven_(req));

  if (!wachtwoordGekozen_()) {
    return antwoord_({ error: 'Kies eerst een wachtwoord bovenaan het Google-script.' });
  }
  if (!req || req.password !== WACHTWOORD) return antwoord_({ error: 'Het wachtwoord klopt niet.' });

  if (actie === 'ophalen') return antwoord_(ophalen_(req.lijst));
  if (actie === 'sluiten' || actie === 'openen') return antwoord_(openOfDicht_(req.lijst, actie === 'openen'));
  if (actie === 'wissen') return antwoord_(wissen_(req.lijst));
  if (actie) return antwoord_({ error: 'Onbekende actie. Werk de website of het script bij.' });

  // Geen actie: de mails versturen.

  const berichten = Array.isArray(req.messages) ? req.messages : [];
  if (berichten.length === 0) return antwoord_({ error: 'Geen ontvangers.' });
  if (berichten.length > MAX_PER_KEER) return antwoord_({ error: 'Maximaal ' + MAX_PER_KEER + ' mails per keer.' });
  for (const m of berichten) {
    if (!m || !geldigAdres_(m.to) || !tekst_(m.name, 100) || !/^[A-Za-z0-9_-]{20,1500}$/.test(String(m.token))) {
      return antwoord_({ error: 'Ongeldig e-mailadres, naam of link.' });
    }
  }
  const resterend = MailApp.getRemainingDailyQuota();
  if (berichten.length > resterend) {
    return antwoord_({ error: 'Gmail laat vandaag nog maar ' + resterend + ' mails toe. Probeer morgen opnieuw.' });
  }

  const thema = THEMAS[req.theme] || THEMAS.gotcha;
  const spel = tekst_(req.eventName, 80) || 'Gotcha';
  const result = { sent: [], failed: [] };
  for (const m of berichten) {
    const mail = maakMail_(thema, spel, tekst_(m.name, 100), WEBSITE + '#/r/' + m.token);
    try {
      MailApp.sendEmail({ to: m.to.trim(), subject: mail.onderwerp, body: mail.tekst, htmlBody: mail.html, name: spel });
      result.sent.push(m.to.trim());
    } catch (err) {
      result.failed.push({ to: m.to.trim(), error: String((err && err.message) || err) });
    }
  }
  return antwoord_(result);
}

/* ---------- Inschrijvingen ---------- */

function eigenschappen_() {
  return PropertiesService.getScriptProperties();
}

function geldigeLijst_(lijst) {
  return typeof lijst === 'string' && /^[A-Za-z0-9_-]{8,40}$/.test(lijst);
}

/** Bewaart of wijzigt één inschrijving. Geeft het id terug om later te kunnen wijzigen. */
function inschrijven_(req) {
  if (!wachtwoordGekozen_()) return { error: 'De organisator heeft het Google-script nog niet afgewerkt.' };
  if (!geldigeLijst_(req.lijst)) return { error: 'Ongeldige inschrijflink.' };
  const naam = tekst_(req.name, 100);
  const adres = tekst_(req.email, 254);
  const wens = tekst_(req.wish, 100);
  if (!naam) return { error: 'Vul je naam in.' };
  if (!geldigAdres_(adres)) return { error: 'Vul een geldig e-mailadres in.' };

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const props = eigenschappen_();
    if (props.getProperty('dicht_' + req.lijst)) return { error: 'De inschrijving is gesloten. Vraag het aan de organisator.' };
    const prefix = 'i_' + req.lijst + '_';
    let id = typeof req.id === 'string' && /^[A-Za-z0-9-]{10,40}$/.test(req.id) ? req.id : '';
    if (!id || !props.getProperty(prefix + id)) {
      const aantal = Object.keys(props.getProperties()).filter(function (k) {
        return k.indexOf(prefix) === 0;
      }).length;
      if (aantal >= MAX_INSCHRIJVINGEN) return { error: 'Deze lijst is vol.' };
      id = Utilities.getUuid();
    }
    props.setProperty(prefix + id, JSON.stringify({ name: naam, email: adres, wish: wens, at: new Date().toISOString() }));
    return { ok: true, id: id };
  } finally {
    lock.releaseLock();
  }
}

function ophalen_(lijst) {
  if (!geldigeLijst_(lijst)) return { error: 'Ongeldige lijst.' };
  const prefix = 'i_' + lijst + '_';
  const alles = eigenschappen_().getProperties();
  const inschrijvingen = [];
  Object.keys(alles).forEach(function (k) {
    if (k.indexOf(prefix) !== 0) return;
    try {
      const v = JSON.parse(alles[k]);
      inschrijvingen.push({ id: k.slice(prefix.length), name: v.name, email: v.email, wish: v.wish || '', at: v.at });
    } catch (err) {
      // beschadigde inschrijving overslaan
    }
  });
  inschrijvingen.sort(function (a, b) {
    return String(a.at).localeCompare(String(b.at));
  });
  return { inschrijvingen: inschrijvingen, open: !eigenschappen_().getProperty('dicht_' + lijst) };
}

function openOfDicht_(lijst, open) {
  if (!geldigeLijst_(lijst)) return { error: 'Ongeldige lijst.' };
  if (open) eigenschappen_().deleteProperty('dicht_' + lijst);
  else eigenschappen_().setProperty('dicht_' + lijst, '1');
  return { open: open };
}

/** Verwijdert alle inschrijvingen van een lijst (bij een nieuw spel). */
function wissen_(lijst) {
  if (!geldigeLijst_(lijst)) return { error: 'Ongeldige lijst.' };
  const props = eigenschappen_();
  Object.keys(props.getProperties()).forEach(function (k) {
    if (k.indexOf('i_' + lijst + '_') === 0 || k === 'dicht_' + lijst) props.deleteProperty(k);
  });
  return { ok: true };
}

/* ---------- Mails ---------- */

function maakMail_(thema, spel, naam, link) {
  const e = escape_;
  return {
    onderwerp: thema.emoji + ' Jouw geheime opdracht voor ' + spel,
    tekst:
      'Hallo ' + naam + ',\n\n' +
      'Open deze link om je ' + thema.wat + ' te zien. Zorg dat niemand meekijkt!\n\n' +
      link + '\n\n' +
      'Veel plezier met ' + spel + '!',
    html:
      '<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;text-align:center;color:#0f172a">' +
      '<div style="font-size:40px">' + thema.emoji + '</div>' +
      '<div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#64748b;font-weight:bold">' + e(spel) + '</div>' +
      '<p style="font-size:18px;margin:24px 0 8px">Hallo ' + e(naam) + ',</p>' +
      '<p style="color:#475569">Klik op de knop om je ' + thema.wat + ' te zien. Zorg dat niemand meekijkt!</p>' +
      '<p style="margin:24px 0"><a href="' + e(link) + '" style="background:' + thema.kleur +
      ';color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:12px;display:inline-block">Toon mijn ' +
      thema.wat + '</a></p>' +
      '<p style="font-size:11px;color:#94a3b8">Werkt de knop niet? Kopieer deze link: ' + e(link) + '</p>' +
      '</div>',
  };
}

function antwoord_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function geldigAdres_(s) {
  return typeof s === 'string' && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
}

function tekst_(s, max) {
  return typeof s === 'string' ? s.trim().slice(0, max) : '';
}

function escape_(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
