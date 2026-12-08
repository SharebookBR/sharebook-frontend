import { Component, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { ToastrService } from 'ngx-toastr';
import { AuthenticationService } from 'src/app/core/services/authentication/authentication.service';
import { GoogleAnalyticsService } from 'src/app/core/services/analytics/google-analytics.service';
import {
  BrowserStorageService,
  PENDING_EMAIL_CONFIRMATION_EMAIL_KEY,
} from 'src/app/core/services/platform/browser-storage.service';
import * as AppConst from 'src/app/core/utils/app.const';

@Component({
    selector: 'app-form',
    templateUrl: './login.component.html',
    styleUrls: ['./login.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class LoginComponent implements OnInit, OnDestroy {
  formGroup: UntypedFormGroup;
  returnUrl: string;
  recaptchaRequired = false;
  private failedAttempts = 0;

  private _destroySubscribes$ = new Subject<void>();

  constructor(
    private _scAuthentication: AuthenticationService,
    private _route: ActivatedRoute,
    private _router: Router,
    private _formBuilder: UntypedFormBuilder,
    private _toastr: ToastrService,
    private _ga: GoogleAnalyticsService,
    private _browserStorage: BrowserStorageService
  ) {
    this.formGroup = _formBuilder.group({
      email: ['', [Validators.required]],
      password: ['', [Validators.required]],
      recaptchaReactive: ['']
    });
  }

  ngOnInit() {
    // reset login status
    this._scAuthentication.logout();

    // get return url from route parameters or default to '/'
    this.returnUrl = this._route.snapshot.queryParams['returnUrl'] || '/panel';
  }

  loginUser() {
    if (this.formGroup.valid) {
      this._scAuthentication.login(
        this.formGroup.value.email,
        this.formGroup.value.password,
        this.formGroup.value.recaptchaReactive
      )
      .pipe(
        takeUntil(this._destroySubscribes$)
      )
      .subscribe(
        data => {
          if (data.success || data.authenticated) {
            this._ga.sendEvent('login', { method: 'email' });
            this._router.navigateByUrl(this.returnUrl);
          } else {
            this._toastr.error(data.messages[0]);
          }
        },
        error => {
          const messages = Array.isArray(error) ? error : error?.error?.messages || [];
          const message = messages.join(' ') || error?.message || 'Não foi possível entrar agora.';

          if (message === 'Confirme seu e-mail antes de entrar.') {
            this._browserStorage.setSessionItem(
              PENDING_EMAIL_CONFIRMATION_EMAIL_KEY,
              this.formGroup.controls['email'].value
            );
            this._router.navigate(['/confirmar-email'], {
              state: {
                email: this.formGroup.controls['email'].value,
                pendingLogin: true,
              }
            });
            return;
          }

          this.failedAttempts++;
          if (this.failedAttempts >= 2 || messages.some((message: string) => /reCAPTCHA/i.test(message))) {
            this.recaptchaRequired = true;
            this.formGroup.controls['recaptchaReactive'].setValidators(Validators.required);
          }
          this.formGroup.controls['recaptchaReactive'].setValue(null);
          this.formGroup.controls['recaptchaReactive'].updateValueAndValidity();
          this._toastr.error(message);
        }
      );
    }
  }

  ngOnDestroy() {
    this._destroySubscribes$.next();
    this._destroySubscribes$.complete();
  }
}
