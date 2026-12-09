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
} from 'src/app/core/services/platform/browser-storage.service';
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

  public state: 'pending' | 'success' = 'pending';
  public message = 'Sua conta está criada. Quando estiver pronto, escolha enviar um código para confirmar seu e-mail.';
  public error = '';
  public isSendingCode = false;
  public isConfirmingCode = false;
  public hasSentCode = false;
  public hasKnownEmail = false;
  public resendCooldownSeconds = 0;
  public sendFeedback = '';
  public isSendFeedbackVisible = false;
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
    private _browserStorage: BrowserStorageService
  ) {}

  ngOnInit() {
    const state = this._router.getCurrentNavigation()?.extras.state ?? this._location.getState();
    const navigationEmail = this.getStateValue(state, 'email')
      ?? this._browserStorage.getSessionItem(PENDING_EMAIL_CONFIRMATION_EMAIL_KEY);
    const pendingLogin = this.getStateValue(state, 'pendingLogin');
    if (typeof navigationEmail === 'string') {
      this.emailControl.setValue(navigationEmail);
      this.hasKnownEmail = true;
    }

    if (pendingLogin === true) {
      this.message = 'Sua conta já existe. Confirme seu e-mail para entrar no Sharebook.';
    }

    this.codeControl.disable();
  }

  sendCode() {
    if (this.resendCooldownSeconds > 0) {
      return;
    }

    if (this.emailControl.invalid) {
      this.emailControl.markAsTouched();
      return;
    }

    this.isSendingCode = true;
    this.error = '';
    this._browserStorage.setSessionItem(PENDING_EMAIL_CONFIRMATION_EMAIL_KEY, this.emailControl.value);
    this._userService
      .sendEmailConfirmationCode(this.emailControl.value)
      .pipe(
        takeUntil(this._destroy$),
        catchError((error) => {
          this.error = this.getErrorMessage(
            error,
            'Não foi possível enviar um código agora. Tente novamente em alguns minutos.'
          );
          this.isSendingCode = false;
          return EMPTY;
        })
      )
      .subscribe((response) => {
        this.showSendFeedback(response?.successMessage || 'Código enviado para o seu e-mail.');
        this.hasSentCode = true;
        this.codeControl.enable();
        this.codeControl.reset();
        this.isSendingCode = false;
        this.startResendCooldown();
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
        if (!response?.value?.authenticated) {
          this.error = 'Não foi possível iniciar sua sessão agora. Tente confirmar o código novamente.';
          this.isConfirmingCode = false;
          return;
        }

        this._browserStorage.removeSessionItem(PENDING_EMAIL_CONFIRMATION_EMAIL_KEY);
        this.isConfirmingCode = false;
        this._router.navigate(['/']);
      });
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

  private startResendCooldown(): void {
    this.stopResendCooldown();
    this.resendCooldownSeconds = 30;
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
