import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { UntypedFormControl, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { EMPTY, Subject } from 'rxjs';
import { catchError, takeUntil } from 'rxjs/operators';

import { UserService } from 'src/app/core/services/user/user.service';
import * as AppConst from 'src/app/core/utils/app.const';

@Component({
  selector: 'app-email-confirmation',
  templateUrl: './email-confirmation.component.html',
  styleUrls: ['./email-confirmation.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class EmailConfirmationComponent implements OnInit, OnDestroy {
  public state: 'pending' | 'success' = 'pending';
  public message = 'Envie um código quando estiver pronto para confirmar seu e-mail.';
  public error = '';
  public isSendingCode = false;
  public isConfirmingCode = false;
  public emailControl = new UntypedFormControl('', [
    Validators.required,
    Validators.pattern(AppConst.emailPattern)
  ]);
  public codeControl = new UntypedFormControl('', [
    Validators.required,
    Validators.pattern('^[0-9]{6}$')
  ]);
  private _destroy$ = new Subject<void>();

  constructor(
    private _router: Router,
    private _userService: UserService
  ) {}

  ngOnInit() {
    const navigationEmail = this._router.getCurrentNavigation()?.extras.state?.['email'];
    if (typeof navigationEmail === 'string') {
      this.emailControl.setValue(navigationEmail);
    }

  }

  sendCode() {
    if (this.emailControl.invalid) {
      this.emailControl.markAsTouched();
      return;
    }

    this.isSendingCode = true;
    this.error = '';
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
        this.message = response?.successMessage || 'Enviamos um código para o seu e-mail.';
        this.isSendingCode = false;
      });
  }

  confirmCode() {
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
        this.state = 'success';
        this.message = response?.successMessage || 'E-mail confirmado com sucesso.';
        this.isConfirmingCode = false;
      });
  }

  private getErrorMessage(error: any, fallback: string): string {
    if (Array.isArray(error)) {
      return error.join(' ') || fallback;
    }

    return error?.error?.messages?.join(' ') || error?.message || fallback;
  }

  ngOnDestroy() {
    this._destroy$.next();
    this._destroy$.complete();
  }
}
