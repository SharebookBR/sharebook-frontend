import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { EMPTY, Subject } from 'rxjs';
import { catchError, switchMap, takeUntil } from 'rxjs/operators';

import { UserService } from 'src/app/core/services/user/user.service';

@Component({
  selector: 'app-email-confirmation',
  templateUrl: './email-confirmation.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class EmailConfirmationComponent implements OnInit, OnDestroy {
  public state: 'loading' | 'success' | 'error' | 'resent' | 'resend_error' = 'loading';
  public message = '';
  private _destroy$ = new Subject<void>();

  constructor(private _route: ActivatedRoute, private _userService: UserService) {}

  ngOnInit() {
    this._route.params
      .pipe(
        takeUntil(this._destroy$),
        switchMap((params) => {
          const token = params['token'] || '';
          if (!token) {
            this.state = 'error';
            this.message = 'O link de confirmação é inválido.';
            return EMPTY;
          }

          return this._userService.confirmEmail(token).pipe(
            catchError((error) => {
              this.state = 'error';
              this.message = error?.error?.messages?.[0] || 'Não foi possível confirmar este e-mail.';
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
    this._userService
      .resendEmailConfirmation()
      .pipe(
        takeUntil(this._destroy$),
        catchError((error) => {
          this.state = 'resend_error';
          this.message = error?.status === 401
            ? 'Entre na sua conta para pedir um novo link.'
            : 'Não foi possível enviar um novo link agora. Tente novamente em alguns minutos.';
          return EMPTY;
        })
      )
      .subscribe((response) => {
        this.state = 'resent';
        this.message = response?.successMessage || 'Enviamos um novo link para o seu e-mail.';
      });
  }

  ngOnDestroy() {
    this._destroy$.next();
    this._destroy$.complete();
  }
}
