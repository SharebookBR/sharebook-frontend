import { Component, ElementRef, OnInit, OnDestroy, ChangeDetectionStrategy, ViewChild } from '@angular/core';
import { UntypedFormBuilder, UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { ToastrService } from 'ngx-toastr';

import { UserService } from 'src/app/core/services/user/user.service';
import { GoogleAnalyticsService } from 'src/app/core/services/analytics/google-analytics.service';

import { PasswordValidation } from 'src/app/core/utils/passwordValidation';
import { AddressService } from 'src/app/core/services/address/address.service';
import {
  BrowserStorageService,
  PENDING_EMAIL_CONFIRMATION_EMAIL_KEY,
} from 'src/app/core/services/platform/browser-storage.service';
import * as AppConst from 'src/app/core/utils/app.const';
import { Address } from 'src/app/core/models/address';

@Component({
    selector: 'app-form',
    templateUrl: './register.component.html',
    styleUrls: ['./register.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class RegisterComponent implements OnInit, OnDestroy {
  @ViewChild('registrationForm') registrationForm?: ElementRef<HTMLFormElement>;

  formGroup: UntypedFormGroup;
  address = new Address();
  isGettingAddress: boolean;
  isMinor = false;
  attemptedSubmit = false;
  captchaResetMessage = '';
  currentStep = 1;

  private readonly stepFields: Record<number, string[]> = {
    1: ['name', 'age', 'parentEmail', 'email', 'password', 'confirmPassword', 'phone'],
    2: ['postalCode', 'street', 'number', 'neighborhood', 'city', 'state', 'country'],
    3: ['acceptTermOfUse', 'recaptchaReactive'],
  };

  private _destroySubscribes$ = new Subject<void>();

  constructor(
    private _scUser: UserService,
    private _router: Router,
    private _formBuilder: UntypedFormBuilder,
    private _AddressService: AddressService,
    private _toastr: ToastrService,
    private _ga: GoogleAnalyticsService,
    private _browserStorage: BrowserStorageService
  ) {
    this.formGroup = _formBuilder.group(
      {
        name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(200)]],
        age: ['', [Validators.required, Validators.max(100), Validators.min(8)]],
        parentEmail: [{ value: '', disabled: true }, [Validators.required, Validators.pattern(AppConst.emailPattern)]],
        email: ['', [Validators.required, Validators.pattern(AppConst.emailPattern)]],
        password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(32)]],
        confirmPassword: ['', [Validators.required]],
        phone: ['', [Validators.required, Validators.pattern(AppConst.phonePattern)]],
        postalCode: ['', [Validators.required, Validators.pattern(AppConst.postalCodePattern)]],
        street: ['', [Validators.required]],
        number: ['', [Validators.required]],
        complement: [''],
        neighborhood: ['', [Validators.required]],
        city: ['', [Validators.required]],
        state: ['', [Validators.required]],
        country: ['', [Validators.required]],
        allowSendingEmail: [false, null],
        acceptTermOfUse: [false, Validators.requiredTrue],
        recaptchaReactive: new UntypedFormControl(null, Validators.required),
      },
      {
        validators: PasswordValidation.MatchPassword,
      }
    );
  }

  ngOnInit() {
    this.formGroup.controls['age'].valueChanges.subscribe((age) => {
      if (age < 12) {
        this.isMinor = true;
        this.formGroup.controls['parentEmail'].enable();
      } else {
        this.isMinor = false;
        this.formGroup.controls['parentEmail'].reset();
        this.formGroup.controls['parentEmail'].disable();
      }
    });
  }

  registerUser() {
    if (this.formGroup.invalid) {
      this.attemptedSubmit = true;
      this.formGroup.markAllAsTouched();
      this.moveToFirstInvalidStep();
      return;
    }

    this._scUser
        .register(this.formGroup.value)
        .pipe(takeUntil(this._destroySubscribes$))
        .subscribe(
          (data) => {
            if (data.success || data.authenticated) {
              this._ga.sendEvent('sign_up', { method: 'email' });
              const msg = data.successMessage
                ? data.successMessage
                : 'Cadastro realizado. Envie um código para confirmar seu e-mail quando estiver pronto.';
              this._toastr.success(msg);
              this._browserStorage.setSessionItem(
                PENDING_EMAIL_CONFIRMATION_EMAIL_KEY,
                this.formGroup.controls['email'].value
              );
              this._router.navigate(['/confirmar-email'], {
                state: { email: this.formGroup.controls['email'].value }
              });
            } else {
              this.handleRegistrationFailure(data.messages);
            }
          },
          (error) => {
            this.handleRegistrationFailure(error);
          }
        );
  }

  nextStep(): void {
    const invalidField = this.firstInvalidField(this.currentStep);
    if (invalidField) {
      this.attemptedSubmit = true;
      this.stepFields[this.currentStep].forEach(name => this.formGroup.controls[name].markAsTouched());
      this.focusField(invalidField);
      return;
    }

    this.currentStep++;
    this.focusField(this.stepFields[this.currentStep][0]);
  }

  previousStep(): void {
    this.currentStep--;
    this.focusField(this.stepFields[this.currentStep][0]);
  }

  resetRecaptcha(): void {
    // Reset only the CAPTCHA control. Everything the person already typed stays in the form.
    const recaptcha = this.formGroup.controls['recaptchaReactive'];
    recaptcha.reset(null);
    recaptcha.markAsUntouched();
    this.captchaResetMessage = 'Novo desafio pronto. Marque a caixa novamente; seus dados continuam preenchidos.';
  }

  get invalidFieldNames(): string[] {
    return this.invalidFieldNamesForStep(this.currentStep);
  }

  private invalidFieldNamesForStep(step: number): string[] {
    const labels: Record<string, string> = {
      name: 'nome',
      age: 'idade',
      parentEmail: 'e-mail do responsável',
      email: 'e-mail',
      password: 'senha',
      confirmPassword: 'confirmação de senha',
      phone: 'telefone',
      postalCode: 'CEP',
      street: 'logradouro',
      number: 'número',
      neighborhood: 'bairro',
      city: 'cidade',
      state: 'estado',
      country: 'país',
      acceptTermOfUse: 'aceite dos Termos de Uso',
      recaptchaReactive: 'reCAPTCHA',
    };

    return this.stepFields[step]
      .filter(name => {
        const control = this.formGroup.controls[name];
        return control.enabled && control.invalid;
      })
      .map(name => labels[name]);
  }

  private handleRegistrationFailure(error: unknown): void {
    const message = this.getErrorMessage(error);

    if (message.toLowerCase().includes('recaptcha')) {
      this.resetRecaptcha();
      this._toastr.error('O reCAPTCHA expirou ou já foi usado. Marque a caixa novamente; seus dados foram preservados.');
      return;
    }

    this._toastr.error(message);
  }

  private moveToFirstInvalidStep(): void {
    const step = Object.keys(this.stepFields)
      .map(Number)
      .find(candidate => this.firstInvalidField(candidate));

    if (!step) return;

    this.currentStep = step;
    this.focusField(this.firstInvalidField(step)!);
  }

  private firstInvalidField(step: number): string | undefined {
    return this.stepFields[step].find(name => {
      const control = this.formGroup.controls[name];
      return control.enabled && control.invalid;
    });
  }

  private focusField(name: string): void {
    setTimeout(() => {
      const selector = name === 'recaptchaReactive'
        ? '#recaptcha-field'
        : `[formControlName="${name}"]`;
      const element = this.registrationForm?.nativeElement.querySelector<HTMLElement>(selector);
      if (!element) return;

      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      element.focus({ preventScroll: true });
    });
  }

  private getErrorMessage(error: unknown): string {
    if (Array.isArray(error)) {
      return error.join(' ') || 'Não foi possível criar sua conta agora.';
    }

    if (typeof error === 'string') {
      return error;
    }

    const candidate = error as { messages?: unknown; message?: unknown } | null;
    if (Array.isArray(candidate?.messages)) {
      return candidate.messages.join(' ') || 'Não foi possível criar sua conta agora.';
    }

    return typeof candidate?.message === 'string'
      ? candidate.message
      : 'Não foi possível criar sua conta agora.';
  }

  getAddressByPostalCode(postalCode: string) {
    this.isGettingAddress = true;

    this._AddressService
      .getAddressByPostalCode(postalCode)
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe((address: Address) => {
        if (!address.street) {
          this.isGettingAddress = false;
          return;
        }
        this.address = address;
        this.address.country = 'Brasil';
        this.formGroup.controls['street'].setValue((this.address.street || '').substring(0, 80));
        this.formGroup.controls['complement'].setValue((this.address.complement || '').substring(0, 50));
        this.formGroup.controls['neighborhood'].setValue((this.address.neighborhood || '').substring(0, 50));
        this.formGroup.controls['city'].setValue((this.address.city || '').substring(0, 50));
        this.formGroup.controls['state'].setValue((this.address.state || '').substring(0, 30));
        this.formGroup.controls['country'].setValue((this.address.country || '').substring(0, 50));
        this.isGettingAddress = false;
      });
  }

  ngOnDestroy() {
    this._destroySubscribes$.next();
    this._destroySubscribes$.complete();
  }
}
