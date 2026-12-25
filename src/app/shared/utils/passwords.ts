/** Same rule as the server: at least 8 characters with a letter and a number. */
export const passwordOk = (p: string | null | undefined): boolean => !!p && /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/.test(p);

/** A starting password that is easy to read out or write down: no 0/O or 1/l/I. */
export function makePassword(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ', digits = '23456789';
  const rnd = (n: number) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  const pick = (s: string) => s[rnd(s.length)];
  const part = () => pick(letters) + pick(letters) + pick(digits) + pick(letters);
  return `${part()}-${part()}-${pick(digits)}${pick(digits)}`;
}
