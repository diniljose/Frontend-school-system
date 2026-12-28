import { Directive, ElementRef, Injectable, Input, OnChanges, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { environment } from '../../../environments/environment';

/**
 * Question pictures are private: the app asks the server for a link that works for a few minutes.
 * Links are kept until shortly before they expire, so a paper with many pictures asks only once.
 */
@Injectable({ providedIn: 'root' })
export class TestMediaService {
  private api = inject(ApiService);
  private cache = new Map<string, { url: string; until: number; p?: Promise<string> }>();

  /** full address (also works inside the print window) */
  private abs(u: string) {
    if (/^https?:\/\//i.test(u)) return u;
    const rel = `${environment.apiUrl.replace(/\/+$/, '')}${u}`;
    return /^https?:\/\//i.test(rel) ? rel : `${location.origin}${rel.startsWith('/') ? '' : '/'}${rel}`;
  }

  /** staff: any picture; student: pass the attempt id, only pictures of that test */
  url(id: string, attemptId?: string): Promise<string> {
    const k = `${attemptId || ''}:${id}`;
    const hit = this.cache.get(k);
    if (hit && (hit.p || hit.until > Date.now() + 20_000)) return hit.p || Promise.resolve(hit.url);
    const path = attemptId ? `/my-tests/attempts/${attemptId}/media/${id}` : `/tests/media/${id}/url`;
    const p = firstValueFrom(this.api.get<any>(path)).then((r: any) => {
      const d = r?.data ?? r;
      const url = this.abs(d.url);
      this.cache.set(k, { url, until: d.expiresAt || Date.now() + 240_000 });
      return url;
    }).catch(e => { this.cache.delete(k); throw e; });
    this.cache.set(k, { url: '', until: 0, p });
    return p;
  }

  forget(id: string, attemptId?: string) { this.cache.delete(`${attemptId || ''}:${id}`); }

  async upload(file: File): Promise<string> {
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) throw new Error('Use a PNG, JPG, WEBP or GIF picture.');
    if (file.size > 5 * 1024 * 1024) throw new Error('Pictures can be up to 5 MB.');
    const fd = new FormData();
    fd.append('file', file, file.name);
    const r: any = await firstValueFrom(this.api.post<any>('/tests/media', fd));
    const d = r?.data ?? r;
    this.cache.set(`:${d._id}`, { url: this.abs(d.url), until: d.expiresAt || Date.now() + 240_000 });
    return d._id;
  }
}

/** <img [appTestImg]="mediaId" [attempt]="attemptId"> */
@Directive({ selector: 'img[appTestImg]', standalone: true })
export class TestImgDirective implements OnChanges {
  @Input('appTestImg') id?: string | null;
  @Input() attempt?: string;
  private el = inject(ElementRef<HTMLImageElement>);
  private media = inject(TestMediaService);
  ngOnChanges(): void {
    const img = this.el.nativeElement as HTMLImageElement;
    if (!this.id) { img.removeAttribute('src'); return; }
    const want = this.id;
    this.media.url(want, this.attempt).then(u => { if (this.id === want) img.src = u; }).catch(() => img.alt = 'Picture could not load');
    img.onerror = () => {   // link expired while the page was open: ask again once
      if (img.dataset['retried']) return;
      img.dataset['retried'] = '1';
      this.media.forget(want, this.attempt);
      this.media.url(want, this.attempt).then(u => (img.src = u)).catch(() => {});
    };
  }
}
