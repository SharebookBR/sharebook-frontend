import { isPlatformBrowser } from '@angular/common';
import { Component, Inject, OnInit, ChangeDetectionStrategy, PLATFORM_ID } from '@angular/core';
import { BrowserStorageService } from '../../core/services/platform/browser-storage.service';

@Component({
    selector: 'app-cookie-consent',
    templateUrl: './cookieconsent.component.html',
    styleUrls: ['./cookieconsent.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class CookieConsentComponent implements OnInit {
  public consent: any = {
    text:
      'Esse site salva cookies para uma melhor experiência de usuário. Saiba mais lendo nossa',
    link: 'Política de Privacidade.',
    accept: 'Quero continuar',
    close: 'Fechar',
  };
  // SSR must not render this browser-only preference before localStorage is available.
  public consentHide = true;

  constructor(
    @Inject(PLATFORM_ID) private readonly platformId: object,
    private readonly browserStorage: BrowserStorageService,
  ) {}

  ngOnInit() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.consentHide = this.browserStorage.getItem('cookieconsent_status') === 'true';
  }

  public consentUser(): void {
    this.browserStorage.setItem('cookieconsent_status', 'true');
    this.consentHide = true;
  }
}
