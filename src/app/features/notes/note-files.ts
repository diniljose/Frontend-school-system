import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { environment } from '../../../environments/environment';

/** full address of a signed link from the server */
function abs(u: string) {
  if (/^https?:\/\//i.test(u)) return u;
  const rel = `${environment.apiUrl.replace(/\/+$/, '')}${u}`;
  return /^https?:\/\//i.test(rel) ? rel : `${location.origin}${rel.startsWith('/') ? '' : '/'}${rel}`;
}

/** Open a note's file in a new tab (the link works for a few minutes only). */
export async function openNoteFile(api: ApiService, toast: ToastService, path: string) {
  const w = window.open('', '_blank');          // opened now, so pop-up blockers allow it
  try {
    const r: any = await firstValueFrom(api.get<any>(path));
    const d = r?.data ?? r;
    if (w) w.location.href = abs(d.url); else window.location.href = abs(d.url);
  } catch (e: any) {
    w?.close();
    if (!e?.shownByApp) toast.error(e?.error?.message || 'Could not open the file');
  }
}

export function fileSize(n: number) {
  if (!n) return '';
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}
