import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ToastrModule } from 'ngx-toastr';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { NgxMaskModule } from 'ngx-mask';
import { RouterTestingModule } from '@angular/router/testing';
import { Router } from '@angular/router';
import { RegisterComponent } from './register.component';
import { AccountJourneyComponent } from 'src/app/shared/account-journey/account-journey.component';
import { RecaptchaComponent } from 'src/app/core/recaptcha/recaptcha.component';
import { RECAPTCHA_SETTINGS } from 'src/app/core/recaptcha/recaptcha-settings';

import { AppConfigModule } from 'src/app/app-config.module';
import { UserService } from 'src/app/core/services/user/user.service';
import { AddressService } from 'src/app/core/services/address/address.service';
import { GoogleAnalyticsService } from 'src/app/core/services/analytics/google-analytics.service';
import { DebugElement } from '@angular/core';
import { By } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { map } from 'rxjs/operators';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';

describe('RegisterComponent', () => {
  let component: RegisterComponent;
  let fixture: ComponentFixture<RegisterComponent>;
  let debugElement: DebugElement;
  let addressService: AddressService;
  let userService: UserService;

  const googleAnalyticsMock = {
    sendEvent: jasmine.createSpy('sendEvent'),
  };

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
    declarations: [RegisterComponent, RecaptchaComponent, AccountJourneyComponent],
    imports: [FormsModule,
        ReactiveFormsModule,
        NgxMaskModule.forRoot(),
        RouterTestingModule,
        AppConfigModule,
        ToastrModule.forRoot(),
        NoopAnimationsModule],
    providers: [
        UserService,
        AddressService,
        { provide: GoogleAnalyticsService, useValue: googleAnalyticsMock },
        { provide: RECAPTCHA_SETTINGS, useValue: { siteKey: 'test-site-key' } },
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideHttpClientTesting(),
    ]
}).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RegisterComponent);
    component = fixture.componentInstance;
    debugElement = fixture.debugElement;
    addressService = TestBed.inject(AddressService);
    userService = TestBed.inject(UserService);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the first step of the account journey before the form', () => {
    const journey = debugElement.query(By.css('app-account-journey'));

    expect(journey.nativeElement.textContent).toContain('Etapa 1 de 2');
    expect(journey.nativeElement.textContent).toContain('Cadastro');
    expect(journey.nativeElement.textContent).toContain('Confirme o e-mail');
    expect(journey.nativeElement.textContent).not.toContain('Começar');
    expect(debugElement.query(By.css('.registration-form__steps'))).toBeNull();
  });

  it('confirmPassword field validity', () => {
    const password = component.formGroup.controls['password'];
    const confirmPassword = component.formGroup.controls['confirmPassword'];
    expect(confirmPassword.valid).toBeFalsy();

    confirmPassword.setValue('');
    expect(confirmPassword.hasError('required')).toBeTruthy();

    password.setValue('A'.repeat(6));
    confirmPassword.setValue('A');
    expect(confirmPassword.valid).toBeFalsy();

    confirmPassword.setValue('A'.repeat(6));
    expect(confirmPassword.hasError('MatchPassword')).toBeFalsy();
  });

  it('does not leave the hidden responsible e-mail blocking an adult registration', () => {
    const age = component.formGroup.controls['age'];
    const parentEmail = component.formGroup.controls['parentEmail'];

    expect(parentEmail.disabled).toBeTrue();

    age.setValue(10);
    expect(parentEmail.enabled).toBeTrue();

    age.setValue(30);
    expect(parentEmail.disabled).toBeTrue();
  });

  it('explains which fields still need attention instead of leaving the submit button inert', () => {
    component.registerUser();
    fixture.detectChanges();

    expect(component.attemptedSubmit).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Confira: nome, idade');
  });

  it('lets the person reset an invalid reCAPTCHA without clearing the registration form', () => {
    component.formGroup.patchValue({
      name: 'Raffa Teste',
      email: 'raffa@example.com',
      password: 'segredo',
      recaptchaReactive: 'already-used-token',
    });

    component.resetRecaptcha();
    fixture.detectChanges();

    expect(component.formGroup.controls['recaptchaReactive'].value).toBeNull();
    expect(component.formGroup.controls['name'].value).toBe('Raffa Teste');
    expect(component.formGroup.controls['email'].value).toBe('raffa@example.com');
    expect(component.formGroup.controls['password'].value).toBe('segredo');
    expect(fixture.nativeElement.textContent).toContain('Atualizar reCAPTCHA');
    expect(component.captchaResetMessage).toContain('seus dados continuam preenchidos');
  });

  it('resets the CAPTCHA and preserves the form when the API rejects an expired token', () => {
    component.formGroup.patchValue({
      name: 'Raffa Teste',
      age: 30,
      email: 'raffa@example.com',
      password: 'segredo',
      confirmPassword: 'segredo',
      phone: '(11) 99999-9999',
      postalCode: '01310-940',
      street: 'Avenida Paulista',
      number: '900',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
      country: 'Brasil',
      acceptTermOfUse: true,
      recaptchaReactive: 'expired-token',
    });
    spyOn(userService, 'register').and.returnValue(throwError(() => ['RecaptchaReactive está inválido!']));

    const invalidControls = Object.entries(component.formGroup.controls)
      .filter(([, control]) => control.enabled && control.invalid)
      .map(([name]) => name);
    expect(invalidControls).toEqual([]);

    component.registerUser();

    expect(component.formGroup.controls['recaptchaReactive'].value).toBeNull();
    expect(component.formGroup.controls['email'].value).toBe('raffa@example.com');
    expect(component.formGroup.controls['street'].value).toBe('Avenida Paulista');
    expect(component.captchaResetMessage).toContain('Novo desafio pronto');
  });

  it('postalCode with invalid value', () => {
    spyOn(addressService, 'getAddressByPostalCode').and.returnValue(
      of({ erro: true }).pipe(map((data) => addressService.convertResponseToAddress(data)))
    );
    fixture.detectChanges();

    const postalCode = debugElement.query(By.css('#postalCode')).nativeElement;
    postalCode.dispatchEvent(new Event('blur'));

    expect(addressService.getAddressByPostalCode).toHaveBeenCalled();
    expect(debugElement.query(By.css('#street')).nativeElement.value).toBe('');
    expect(debugElement.query(By.css('#complement')).nativeElement.value).toBe('');
    expect(debugElement.query(By.css('#neighborhood')).nativeElement.value).toBe('');
    expect(debugElement.query(By.css('#city')).nativeElement.value).toBe('');
    expect(debugElement.query(By.css('#state')).nativeElement.value).toBe('');
    expect(debugElement.query(By.css('#country')).nativeElement.value).toBe('');
  });

  it('postalCode with valid value', () => {
    spyOn(addressService, 'getAddressByPostalCode').and.returnValue(
      of({
        cep: '01310-940',
        logradouro: 'Avenida Paulista 900',
        complemento: '',
        bairro: 'Bela Vista',
        localidade: 'São Paulo',
        uf: 'SP',
        unidade: '',
        ibge: '3550308',
        gia: '1004',
      }).pipe(map((data) => addressService.convertResponseToAddress(data)))
    );
    fixture.detectChanges();

    const postalCode = debugElement.query(By.css('#postalCode')).nativeElement;
    postalCode.dispatchEvent(new Event('blur'));

    expect(addressService.getAddressByPostalCode).toHaveBeenCalled();
    expect(debugElement.query(By.css('#street')).nativeElement.value).toBe('Avenida Paulista 900');
    expect(debugElement.query(By.css('#complement')).nativeElement.value).toBe('');
    expect(debugElement.query(By.css('#neighborhood')).nativeElement.value).toBe('Bela Vista');
    expect(debugElement.query(By.css('#city')).nativeElement.value).toBe('São Paulo');
    expect(debugElement.query(By.css('#state')).nativeElement.value).toBe('SP');
    expect(debugElement.query(By.css('#country')).nativeElement.value).toBe('Brasil');
  });

  it('requires accepting the Terms of Use before creating the account', () => {
    component.formGroup.controls['recaptchaReactive'].setValue('valid-token');
    component.registerUser();
    fixture.detectChanges();

    expect(component.formGroup.controls['acceptTermOfUse'].hasError('required')).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Para criar sua conta, aceite os Termos de Uso.');
  });

  it('shows the account and address fields in one registration screen', () => {
    completeFirstStep(component);
    fixture.detectChanges();

    expect(component.formGroup.controls['email'].value).toBe('raffa@example.com');
    expect(debugElement.query(By.css('#postalCode'))).not.toBeNull();
  });

  it('reports the missing fields from the single registration screen', () => {
    component.registerUser();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Confira: nome, idade');
    expect(fixture.nativeElement.textContent).toContain('CEP');
    expect(debugElement.query(By.css('#postalCode'))).not.toBeNull();
  });

  it('starts e-mail confirmation automatically after a successful registration', () => {
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate');
    completeRegistration(component);
    spyOn(userService, 'register').and.returnValue(of({ success: true } as any));

    component.registerUser();

    expect(navigate).toHaveBeenCalledWith(['/confirmar-email'], {
      state: { email: 'raffa@example.com', sendConfirmationCode: true }
    });
  });
});

function completeFirstStep(component: RegisterComponent): void {
  component.formGroup.patchValue({
    name: 'Raffa Teste',
    age: 30,
    email: 'raffa@example.com',
    password: 'segredo',
    confirmPassword: 'segredo',
    phone: '(11) 99999-9999',
  });
}

function completeRegistration(component: RegisterComponent): void {
  completeFirstStep(component);
  component.formGroup.patchValue({
    postalCode: '01310-940',
    street: 'Avenida Paulista',
    number: '900',
    neighborhood: 'Bela Vista',
    city: 'São Paulo',
    state: 'SP',
    country: 'Brasil',
    acceptTermOfUse: true,
    recaptchaReactive: 'valid-token',
  });
}
