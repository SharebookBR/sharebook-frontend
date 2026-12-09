import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export const PENDING_EMAIL_CONFIRMATION_EMAIL_KEY = 'sharebook:pending-email-confirmation';
export const PENDING_EMAIL_CONFIRMATION_SENT_AT_KEY = 'sharebook:pending-email-confirmation-sent-at';

@Injectable({
  providedIn: 'root',
})
export class BrowserStorageService {
  private readonly isBrowser: boolean;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  getItem(key: string): string | null {
    if (!this.isBrowser) {
      return null;
    }

    return localStorage.getItem(key);
  }

  setItem(key: string, value: string): void {
    if (!this.isBrowser) {
      return;
    }

    localStorage.setItem(key, value);
  }

  removeItem(key: string): void {
    if (!this.isBrowser) {
      return;
    }

    localStorage.removeItem(key);
  }

  getSessionItem(key: string): string | null {
    if (!this.isBrowser) {
      return null;
    }

    return sessionStorage.getItem(key);
  }

  setSessionItem(key: string, value: string): void {
    if (!this.isBrowser) {
      return;
    }

    sessionStorage.setItem(key, value);
  }

  removeSessionItem(key: string): void {
    if (!this.isBrowser) {
      return;
    }

    sessionStorage.removeItem(key);
  }
}
