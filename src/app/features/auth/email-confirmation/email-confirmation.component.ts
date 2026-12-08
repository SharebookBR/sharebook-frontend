import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { UntypedFormControl, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, Subject } from 'rxjs';
import { catchError, switchMap, takeUntil } from 'rxjs/operators';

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
  public state: 'loading' | 'pending' | 'success' | 'resent' = 'pending';
  public message = 'Enviamos um link de confirmação. Abra seu e-mail para continuar.';
  public resendError = '';
  public isResending = false;
  public emailControl = new UntypedFormControl('', [
    Validators.required,
    Validators.pattern(AppConst.emailPattern)
  ]);
  private _destroy$ = new Subject<void>();

  constructor(
    private _route: ActivatedRoute,
    private _router: Router,
    private _userService: UserService
  ) {}

  ngOnInit() {
    const navigationEmail = this._router.getCurrentNavigation()?.extras.state?.['email'];
    if (typeof navigationEmail === 'string') {
      this.emailControl.setValue(navigationEmail);
    }

    this._route.params
      .pipe(
        takeUntil(this._destroy$),
        switchMap((params) => {
          const token = params['token'] || '';
          if (!token) {
            this.state = 'pending';
            return EMPTY;
          }

          this.state = 'loading';

          return this._userService.confirmEmail(token).pipe(
            catchError((error) => {
              this.state = 'pending';
              this.message = this.getErrorMessage(error, 'Não foi possível confirmar este e-mail.');
              return EMPTY;
            })
          );
        })
      )
      .subscribe((response) => {
        this.state = 'success';
        this.message = response?.successMessage || 'E-mail confirmado com sucesso.';
      });
  }

  resend() {
    if (this.emailControl.invalid) {
      this.emailControl.markAsTouched();
      return;
    }

    this.isResending = true;
    this.resendError = '';
    this._userService
      .resendEmailConfirmation(this.emailControl.value)
      .pipe(
        takeUntil(this._destroy$),
        catchError((error) => {
          this.resendError = this.getErrorMessage(
            error,
            'Não foi possível enviar um novo link agora. Tente novamente em alguns minutos.'
          );
          this.isResending = false;
          return EMPTY;
        })
      )
      .subscribe((response) => {
        this.state = 'resent';
        this.message = response?.successMessage || 'Enviamos um novo link para o seu e-mail.';
        this.isResending = false;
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
