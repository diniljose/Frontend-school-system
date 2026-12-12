import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, map, tap } from 'rxjs';
import { ApiService } from './api.service';

export interface TuitionAccount {
  _id: string; name: string; email: string; role: 'tutor' | 'learner'; status: string; phone?: string; city?: string;
  learnerType?: 'student' | 'parent'; childName?: string; grade?: string;
  headline?: string; bio?: string; subjects?: string[]; levels?: string[]; mode?: string; languages?: string[];
  experienceYears?: number; hourlyRate?: number; ratingAvg?: number; ratingCount?: number; studentsCount?: number;
  rejectionReason?: string; stats?: any;
}

const TOKEN = 'tuitionToken';
const ACCOUNT = 'tuitionAccount';

/**
 * Tuition marketplace sign-in, kept apart from school logins
 * (own token, own storage keys) so both can be open at once.
 */
@Injectable({ providedIn: 'root' })
export class TuitionService {
  private api = inject(ApiService);
  private router = inject(Router);
  private acct = signal<TuitionAccount | null>(this.read());

  readonly account = this.acct.asReadonly();
  readonly signedIn = computed(() => !!this.acct());
  readonly isTutor = computed(() => this.acct()?.role === 'tutor');

  token(): string | null { try { return localStorage.getItem(TOKEN); } catch { return null; } }

  private read(): TuitionAccount | null {
    try { const t = localStorage.getItem(TOKEN); const a = localStorage.getItem(ACCOUNT); return t && a ? JSON.parse(a) : null; } catch { return null; }
  }

  private save(token: string, account: TuitionAccount) {
    try { localStorage.setItem(TOKEN, token); localStorage.setItem(ACCOUNT, JSON.stringify(account)); } catch { /* private mode */ }
    this.acct.set(account);
  }

  register(body: any): Observable<TuitionAccount> {
    return this.api.post<any>('/tuition/auth/register', body).pipe(map((r: any) => r?.data ?? r), tap(d => this.save(d.token, d.account)), map(d => d.account));
  }

  login(email: string, password: string): Observable<TuitionAccount> {
    return this.api.post<any>('/tuition/auth/login', { email, password }).pipe(map((r: any) => r?.data ?? r), tap(d => this.save(d.token, d.account)), map(d => d.account));
  }

  refresh(): Observable<TuitionAccount> {
    return this.api.get<any>('/tuition/me').pipe(map((r: any) => r?.data ?? r), tap(a => { const t = this.token(); if (t) this.save(t, a); }));
  }

  updateProfile(body: any): Observable<TuitionAccount> {
    return this.api.patch<any>('/tuition/me', body).pipe(map((r: any) => r?.data ?? r), tap(a => { const t = this.token(); if (t) this.save(t, { ...this.acct(), ...a }); }));
  }

  logout(go = true): void {
    try { localStorage.removeItem(TOKEN); localStorage.removeItem(ACCOUNT); } catch { /* ignore */ }
    this.acct.set(null);
    if (go) this.router.navigate(['/learn']);
  }

  // shortcuts
  /** For endpoints that return a plain list (ApiService wraps lists in { data: [...] }). */
  list<T = any>(path: string, params?: any) {
    return this.api.get<any>(path, params).pipe(map((r: any) => { const x = r?.data ?? r; return (Array.isArray(x) ? x : Array.isArray(x?.data) ? x.data : []) as T[]; }));
  }
  get<T = any>(path: string, params?: any) { return this.api.get<any>(path, params).pipe(map((r: any) => (r?.data ?? r) as T)); }
  post<T = any>(path: string, body: any = {}) { return this.api.post<any>(path, body).pipe(map((r: any) => (r?.data ?? r) as T)); }
  patch<T = any>(path: string, body: any = {}) { return this.api.patch<any>(path, body).pipe(map((r: any) => (r?.data ?? r) as T)); }
  del<T = any>(path: string) { return this.api.delete<any>(path).pipe(map((r: any) => (r?.data ?? r) as T)); }
}
