/** Wachtwoord van het Google-script / de e-mailserver, onthouden op deze computer. */
const KEY = 'gotcha.mailPassword';

export function loadPassword(): string {
  try {
    return localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePassword(password: string): void {
  try {
    localStorage.setItem(KEY, password);
  } catch {
    // geen opslag: dan typ je het wachtwoord gewoon opnieuw
  }
}
