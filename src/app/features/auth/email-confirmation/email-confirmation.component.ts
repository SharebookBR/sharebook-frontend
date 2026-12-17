import { Location } from '@angular/common';
import { Component, OnDestroy, OnInit, ChangeDetectionStrategy, ElementRef, ViewChild } from '@angular/core';
import { UntypedFormControl, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { EMPTY, Subject } from 'rxjs';
import { catchError, takeUntil } from 'rxjs/operators';

import { UserService } from 'src/app/core/services/user/user.service';
import {
  BrowserStorageService,
  PENDING_EMAIL_CONFIRMATION_EMAIL_KEY,
  PENDING_EMAIL_CONFIRMATION_SENT_AT_KEY,
} from 'src/app/core/services/platform/browser-storage.service';
import { PlatformService } from 'src/app/core/services/platform/platform.service';
import * as AppConst from 'src/app/core/utils/app.const';

@Component({
  selector: 'app-email-confirmation',
  templateUrl: './email-confirmation.component.html',
  styleUrls: ['./email-confirmation.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class EmailConfirmationComponent implements OnInit, OnDestroy {
  @ViewChild('confirmationCode') private _confirmationCode?: ElementRef<HTMLInputElement>;

  public error = '';
  public isSendingCode = false;
  public isConfirmingCode = false;
  public isConfirmingLink = false;
  public hasSentCode = false;
  public hasKnownEmail = false;
  public resendCooldownSeconds = 0;
  public sendFeedback = '';
  public isSendFeedbackVisible = false;
  public activationToken = '';
  public emailControl = new UntypedFormControl('', [
    Validators.required,
    Validators.pattern(AppConst.emailPattern)
  ]);
  public codeControl = new UntypedFormControl('', [
    Validators.required,
    Validators.pattern('^[0-9]{6}$')
  ]);
  private _destroy$ = new Subject<void>();
  private _resendCooldownTimer?: ReturnType<typeof setInterval>;
  private _sendFeedbackTimer?: ReturnType<typeof setTimeout>;
  private _sendFeedbackRemovalTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private _router: Router,
    private _location: Location,
    private _userService: UserService,
    private _browserStorage: BrowserStorageService,
    private _platform: PlatformService
  ) {}

  ngOnInit() {
    const state = this._router.getCurrentNavigation()?.extras.state ?? this._location.getState();
    const navigationEmail = this.getStateValue(state, 'email')
      ?? this._browserStorage.getSessionItem(PENDING_EMAIL_CONFIRMATION_EMAIL_KEY);
    if (typeof navigationEmail === 'string') {
      this.emailControl.setValue(navigationEmail);
      this.hasKnownEmail = true;
    }

    this.codeControl.disable();

    this.activationToken = this.getActivationToken();
    if (this.activationToken) {
      this._platform.clearUrlFragment();
      return;
    }

    if (this.restoreCodeDeliveryState()) {
      return;
    }

    if (this.getStateValue(state, 'sendConfirmationCode') === true) {
      this.sendCode(true);
    }
  }

  sendCode(automatically = false) {
    if (!automatically && this.resendCooldownSeconds > 0) {
      return;
    }

    if (this.emailControl.invalid) {
      this.emailControl.markAsTouched();
      return;
    }

    this.isSendingCode = true;
    this.error = '';
    this._browserStorage.setSessionItem(PENDING_EMAIL_CONFIRMATION_EMAIL_KEY, this.emailControl.value);
    if (automatically) {
      this.markCodeAsSent();
      this.showSendFeedback('Enviamos um código para o seu e-mail. Pode levar alguns instantes.');
    }
    this._userService
      .sendEmailConfirmationCode(this.emailControl.value)
      .pipe(
        takeUntil(this._destroy$),
        catchError((error) => {
          this.error = automatically
            ? 'Não conseguimos confirmar o envio agora. Aguarde alguns instantes ou envie outro código.'
            : this.getErrorMessage(error, 'Não foi possível enviar um código agora. Tente novamente em alguns minutos.');
          this.isSendingCode = false;
          return EMPTY;
        })
      )
      .subscribe((response) => {
        if (!automatically) {
          this.markCodeAsSent();
          this.codeControl.reset();
          this.showSendFeedback(response?.successMessage || 'Código enviado para o seu e-mail.');
        }
        this.isSendingCode = false;
        setTimeout(() => this._confirmationCode?.nativeElement.focus());
      });
  }

  confirmCode() {
    if (!this.hasSentCode) {
      this.error = 'Envie o código antes de confirmar.';
      return;
    }

    if (this.emailControl.invalid || this.codeControl.invalid) {
      this.emailControl.markAsTouched();
      this.codeControl.markAsTouched();
      return;
    }

    this.isConfirmingCode = true;
    this.error = '';
    this._userService
      .confirmEmail(this.emailControl.value, this.codeControl.value)
      .pipe(
        takeUntil(this._destroy$),
        catchError((error) => {
          this.error = this.getErrorMessage(error, 'Não foi possível confirmar o código agora.');
          this.isConfirmingCode = false;
          return EMPTY;
        })
      )
      .subscribe((response) => {
        this.isConfirmingCode = false;
        this.completeConfirmation(response);
      });
  }

  confirmLink() {
    if (!this.activationToken) {
      return;
    }

    this.isConfirmingLink = true;
    this.error = '';
    this._userService
      .confirmEmailLink(this.activationToken)
      .pipe(
        takeUntil(this._destroy$),
        catchError((error) => {
          this.error = this.getErrorMessage(error, 'Não foi possível confirmar sua conta agora.');
          this.isConfirmingLink = false;
          return EMPTY;
        })
      )
      .subscribe((response) => {
        this.isConfirmingLink = false;
        this.completeConfirmation(response);
      });
  }

  useCodeInstead() {
    this.activationToken = '';
    this.markCodeAsSent();
  }

  private completeConfirmation(response: any): void {
    if (!response?.value?.authenticated) {
      this.error = 'Não foi possível iniciar sua sessão agora. Tente confirmar novamente.';
      return;
    }

    this._browserStorage.removeSessionItem(PENDING_EMAIL_CONFIRMATION_EMAIL_KEY);
    this._browserStorage.removeSessionItem(PENDING_EMAIL_CONFIRMATION_SENT_AT_KEY);
    this._router.navigate(['/']);
  }

  private getActivationToken(): string {
    const fragment = this._platform.getUrlFragment().replace(/^#/, '');
    const encodedToken = fragment.split('&').find(part => part.startsWith('token='))?.slice('token='.length);
    if (!encodedToken) {
      return '';
    }

    try {
      return decodeURIComponent(encodedToken);
    } catch {
      return '';
    }
  }

  private getErrorMessage(error: any, fallback: string): string {
    if (Array.isArray(error)) {
      return error.join(' ') || fallback;
    }

    return error?.error?.messages?.join(' ') || error?.message || fallback;
  }

  private getStateValue(state: unknown, key: string): unknown {
    if (!state || typeof state !== 'object') {
      return undefined;
    }

    return (state as Record<string, unknown>)[key];
  }

  private markCodeAsSent(sentAt = Date.now()): void {
    this.hasSentCode = true;
    this.codeControl.enable();
    this._browserStorage.setSessionItem(PENDING_EMAIL_CONFIRMATION_SENT_AT_KEY, String(sentAt));
    this.startResendCooldown(sentAt);
  }

  private restoreCodeDeliveryState(): boolean {
    const storedSentAt = Number(this._browserStorage.getSessionItem(PENDING_EMAIL_CONFIRMATION_SENT_AT_KEY));
    if (!Number.isFinite(storedSentAt) || storedSentAt <= 0) {
      return false;
    }

    this.hasSentCode = true;
    this.codeControl.enable();
    this.startResendCooldown(storedSentAt);
    return true;
  }

  private startResendCooldown(sentAt = Date.now()): void {
    this.stopResendCooldown();
    this.resendCooldownSeconds = Math.max(0, Math.ceil((sentAt + 30000 - Date.now()) / 1000));
    if (this.resendCooldownSeconds === 0) {
      return;
    }
    this._resendCooldownTimer = setInterval(() => {
      this.resendCooldownSeconds--;
      if (this.resendCooldownSeconds <= 0) {
        this.stopResendCooldown();
      }
    }, 1000);
  }

  private stopResendCooldown(): void {
    if (this._resendCooldownTimer) {
      clearInterval(this._resendCooldownTimer);
      this._resendCooldownTimer = undefined;
    }
    this.resendCooldownSeconds = 0;
  }

  private showSendFeedback(message: string): void {
    if (this._sendFeedbackTimer) {
      clearTimeout(this._sendFeedbackTimer);
    }
    if (this._sendFeedbackRemovalTimer) {
      clearTimeout(this._sendFeedbackRemovalTimer);
    }

    this.sendFeedback = message;
    this.isSendFeedbackVisible = true;
    this._sendFeedbackTimer = setTimeout(() => {
      this.isSendFeedbackVisible = false;
      this._sendFeedbackRemovalTimer = setTimeout(() => this.sendFeedback = '', 300);
    }, 4000);
  }

  ngOnDestroy() {
    this.stopResendCooldown();
    if (this._sendFeedbackTimer) {
      clearTimeout(this._sendFeedbackTimer);
    }
    if (this._sendFeedbackRemovalTimer) {
      clearTimeout(this._sendFeedbackRemovalTimer);
    }
    this._destroy$.next();
    this._destroy$.complete();
  }
}
