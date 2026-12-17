import { Inject, Injectable, PLATFORM_ID, DOCUMENT } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

@Injectable({
  providedIn: 'root',
})
export class PlatformService {
  private readonly browser: boolean;

  constructor(
    @Inject(PLATFORM_ID) platformId: object,
    @Inject(DOCUMENT) private documentRef: Document
  ) {
    this.browser = isPlatformBrowser(platformId);
  }

  isBrowser(): boolean {
    return this.browser;
  }

  getPathname(): string {
    if (!this.browser) {
      return '';
    }

    return this.documentRef?.location?.pathname || '';
  }

  getUrlFragment(): string {
    if (!this.browser) {
      return '';
    }

    return this.documentRef?.location?.hash || '';
  }

  clearUrlFragment(): void {
    if (!this.browser) {
      return;
    }

    const location = this.documentRef.location;
    this.documentRef.defaultView?.history.replaceState(null, '', `${location.pathname}${location.search}`);
  }

  reload(): void {
    if (!this.browser) {
      return;
    }

    window.location.reload();
  }

  scrollToTop(): void {
    if (!this.browser) {
      return;
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }

  open(url: string, target: string = '_blank'): Window | null {
    if (!this.browser) {
      return null;
    }

    return window.open(url, target);
  }

  navigateOpenedWindow(openedWindow: Window | null, url: string): void {
    if (!this.browser) {
      return;
    }

    if (openedWindow) {
      openedWindow.location.href = url;
      return;
    }

    window.open(url, '_blank');
  }

  writeClipboardText(text: string): Promise<void> {
    if (!this.browser || !navigator?.clipboard?.writeText) {
      return Promise.reject(new Error('Clipboard indisponível'));
    }

    return navigator.clipboard.writeText(text);
  }
}
