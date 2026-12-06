/**
 * Gotcha-mail: verstuurt de geheime links vanuit je eigen Gmail.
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
const THEMAS = {
  gotcha: { emoji: '🔪', wat: 'doelwit', kleur: '#b91c1c' },
  santa: { emoji: '🎅', wat: 'geheime persoon', kleur: '#15803d' },
  valentine: { emoji: '💘', wat: 'geheime valentijn', kleur: '#be185d' },
};

/** Controle in de browser: werkt het script en is het wachtwoord gekozen? */
function doGet() {
  const klaar = WACHTWOORD !== 'verander-dit' && WACHTWOORD.trim() !== '';
  return antwoord_({
    ok: klaar,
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
  if (WACHTWOORD === 'verander-dit' || WACHTWOORD.trim() === '') {
    return antwoord_({ error: 'Kies eerst een wachtwoord bovenaan het Google-script.' });
  }
  if (!req || req.password !== WACHTWOORD) return antwoord_({ error: 'Het wachtwoord klopt niet.' });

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
