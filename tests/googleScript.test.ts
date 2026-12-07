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
  const store = new Map<string, string>();
  const PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k: string) => store.get(k) ?? null,
      setProperty: (k: string, v: string) => void store.set(k, v),
      deleteProperty: (k: string) => void store.delete(k),
      getProperties: () => Object.fromEntries(store),
    }),
  };
  const LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
  let uuid = 0;
  const Utilities = { getUuid: () => `uuid-${String(++uuid).padStart(8, '0')}` };
  const ContentService = {
    MimeType: { JSON: 'json' },
    createTextOutput: (text: string) => ({ text, setMimeType: () => ({ text }) }),
  };
  const api = new Function('MailApp', 'ContentService', 'PropertiesService', 'LockService', 'Utilities', `${code}\nreturn { doGet, doPost };`)(
    MailApp,
    ContentService,
    PropertiesService,
    LockService,
    Utilities,
  ) as {
    doGet: (e?: unknown) => { text: string };
    doPost: (e: unknown) => { text: string };
  };
  const post = (body: unknown) => JSON.parse(api.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  const get = (params?: Record<string, string>) => JSON.parse(api.doGet(params ? { parameter: params } : undefined).text);
  return { api, post, get, sent, store };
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

describe('inschrijvingen (google/Code.gs)', () => {
  const lijst = 'abcdefgh12345678';
  const signup = (extra: Record<string, unknown> = {}) => ({ action: 'inschrijven', lijst, name: 'Anna', email: 'anna@x.be', wish: 'Een boek', ...extra });

  it('iedereen met de link kan zich inschrijven; ophalen vraagt het wachtwoord', () => {
    const { post } = load();
    const r = post(signup());
    expect(r.ok).toBe(true);
    expect(post(signup({ name: 'Bert', email: 'bert@x.be', wish: '' })).ok).toBe(true);
    expect(post({ action: 'ophalen', lijst, password: 'fout' }).error).toBe('Het wachtwoord klopt niet.');
    const lijstje = post({ action: 'ophalen', lijst, password: 'geheim123' });
    expect(lijstje.inschrijvingen.map((i: { name: string; wish: string }) => [i.name, i.wish])).toEqual([
      ['Anna', 'Een boek'],
      ['Bert', ''],
    ]);
    expect(lijstje.inschrijvingen[0].id).toBe(r.id);
  });

  it('met het id kan je je inschrijving wijzigen in plaats van dubbel in te schrijven', () => {
    const { post } = load();
    const { id } = post(signup());
    post(signup({ id, wish: 'Toch liever chocolade' }));
    const { inschrijvingen } = post({ action: 'ophalen', lijst, password: 'geheim123' });
    expect(inschrijvingen).toHaveLength(1);
    expect(inschrijvingen[0].wish).toBe('Toch liever chocolade');
  });

  it('controleert naam en e-mailadres', () => {
    const { post } = load();
    expect(post(signup({ name: '' })).error).toBe('Vul je naam in.');
    expect(post(signup({ email: 'geen-adres' })).error).toBe('Vul een geldig e-mailadres in.');
    expect(post(signup({ lijst: 'kort' })).error).toBe('Ongeldige inschrijflink.');
  });

  it('gesloten inschrijving weigert nieuwe inschrijvingen', () => {
    const { post, get } = load();
    expect(get({ lijst }).open).toBe(true);
    post({ action: 'sluiten', lijst, password: 'geheim123' });
    expect(get({ lijst }).open).toBe(false);
    expect(post(signup()).error).toContain('gesloten');
    post({ action: 'openen', lijst, password: 'geheim123' });
    expect(post(signup()).ok).toBe(true);
  });

  it('wissen ruimt de lijst op, andere lijsten blijven', () => {
    const { post } = load();
    post(signup());
    post(signup({ lijst: 'andereLijst00001' }));
    post({ action: 'wissen', lijst, password: 'geheim123' });
    expect(post({ action: 'ophalen', lijst, password: 'geheim123' }).inschrijvingen).toHaveLength(0);
    expect(post({ action: 'ophalen', lijst: 'andereLijst00001', password: 'geheim123' }).inschrijvingen).toHaveLength(1);
  });

  it('zonder gekozen wachtwoord kan niemand zich inschrijven', () => {
    expect(load('verander-dit').post(signup()).error).toContain('nog niet afgewerkt');
  });

  it('de controlepagina meldt de versie (om oude scripts te herkennen)', () => {
    expect(load().get().versie).toBe(2);
  });
});
