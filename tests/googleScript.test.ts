// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Sent {
  to: string;
  subject: string;
  body: string;
  htmlBody: string;
  name: string;
}

/** Laadt google/Code.gs met nagebootste Google-diensten. */
function load(password = 'geheim123', opts: { quota?: number; failFor?: string } = {}) {
  let code = readFileSync(new URL('../google/Code.gs', import.meta.url), 'utf8');
  code = code.replace("const WACHTWOORD = 'verander-dit';", `const WACHTWOORD = ${JSON.stringify(password)};`);
  const sent: Sent[] = [];
  const MailApp = {
    getRemainingDailyQuota: () => opts.quota ?? 100,
    sendEmail: (m: Sent) => {
      if (m.to === opts.failFor) throw new Error('Ongeldig adres');
      sent.push(m);
    },
  };
  const ContentService = {
    MimeType: { JSON: 'json' },
    createTextOutput: (text: string) => ({ text, setMimeType: () => ({ text }) }),
  };
  const api = new Function('MailApp', 'ContentService', `${code}\nreturn { doGet, doPost };`)(MailApp, ContentService) as {
    doGet: () => { text: string };
    doPost: (e: unknown) => { text: string };
  };
  const post = (body: unknown) => JSON.parse(api.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  return { api, post, sent };
}

const token = 'A'.repeat(40);
const valid = {
  password: 'geheim123',
  eventName: 'Gotcha 2026',
  theme: 'gotcha',
  messages: [
    { to: 'anna@x.be', name: 'Anna', token },
    { to: 'bert@x.be', name: 'Bert', token: 'B'.repeat(40) },
  ],
};

describe('Google-script (google/Code.gs)', () => {
  it('verstuurt een mail met enkel de geheime link', () => {
    const { post, sent } = load();
    expect(post(valid)).toEqual({ sent: ['anna@x.be', 'bert@x.be'], failed: [] });
    expect(sent).toHaveLength(2);
    expect(sent[0].to).toBe('anna@x.be');
    expect(sent[0].subject).toBe('🔪 Jouw geheime opdracht voor Gotcha 2026');
    expect(sent[0].body).toContain(`https://max-yousif.github.io/gotcha/#/r/${token}`);
    expect(sent[0].htmlBody).toContain('Toon mijn doelwit');
    expect(sent[0].name).toBe('Gotcha 2026');
  });

  it('weigert een fout wachtwoord en het standaardwachtwoord', () => {
    expect(load().post({ ...valid, password: 'fout' })).toEqual({ error: 'Het wachtwoord klopt niet.' });
    expect(load('verander-dit').post({ ...valid, password: 'verander-dit' }).error).toContain('Kies eerst een wachtwoord');
  });

  it('laat geen andere links of ongeldige adressen toe', () => {
    const { post, sent } = load();
    expect(post({ ...valid, messages: [{ to: 'anna@x.be', name: 'Anna', token: 'https://kwaad.example/x' }] }).error).toBeDefined();
    expect(post({ ...valid, messages: [{ to: 'geen-adres', name: 'Anna', token }] }).error).toBeDefined();
    expect(post({ ...valid, messages: Array(51).fill(valid.messages[0]) }).error).toContain('Maximaal 50');
    expect(sent).toHaveLength(0);
  });

  it('ontsnapt HTML in namen', () => {
    const { post, sent } = load();
    post({ ...valid, eventName: '<b>Spel</b>', messages: [{ to: 'anna@x.be', name: '<script>', token }] });
    expect(sent[0].htmlBody).not.toContain('<script>');
    expect(sent[0].htmlBody).toContain('&lt;script&gt;');
  });

  it('houdt rekening met de dagelijkse limiet van Gmail', () => {
    expect(load('geheim123', { quota: 1 }).post(valid).error).toContain('nog maar 1');
  });

  it('meldt mislukte mails per adres', () => {
    expect(load('geheim123', { failFor: 'bert@x.be' }).post(valid)).toEqual({
      sent: ['anna@x.be'],
      failed: [{ to: 'bert@x.be', error: 'Ongeldig adres' }],
    });
  });

  it('controlepagina', () => {
    expect(JSON.parse(load().api.doGet().text)).toMatchObject({ ok: true });
    expect(JSON.parse(load('verander-dit').api.doGet().text)).toMatchObject({ ok: false });
  });
});
