/**
 * Keeps what someone typed in a "new …" form while they look at another page,
 * so coming back does not mean starting again. Kept only in this browser tab,
 * and never with passwords.
 */
const KEY = (name: string) => `form-draft.${name}`;
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

export function saveDraft(name: string, data: unknown): void {
  try { sessionStorage.setItem(KEY(name), JSON.stringify({ at: Date.now(), data })); } catch { /* storage full or blocked: nothing to keep */ }
}

export function loadDraft<T>(name: string): T | null {
  try {
    const raw = sessionStorage.getItem(KEY(name));
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || typeof v !== 'object' || Date.now() - Number(v.at) > MAX_AGE_MS) { clearDraft(name); return null; }
    return v.data as T;
  } catch { return null; }
}

export function clearDraft(name: string): void {
  try { sessionStorage.removeItem(KEY(name)); } catch { /* ignore */ }
}

/** true when at least one of these values has something typed in it */
export function hasTyped(values: unknown[]): boolean {
  return values.some(v => Array.isArray(v) ? v.length > 0 : typeof v === 'string' ? v.trim() !== '' : v != null && v !== false && v !== '');
}
