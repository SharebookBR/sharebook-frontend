import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';

import { UserService } from 'src/app/core/services/user/user.service';
import {
  BrowserStorageService,
  PENDING_EMAIL_CONFIRMATION_EMAIL_KEY,
  PENDING_EMAIL_CONFIRMATION_SENT_AT_KEY,
} from 'src/app/core/services/platform/browser-storage.service';
import { PlatformService } from 'src/app/core/services/platform/platform.service';
import { AccountJourneyComponent } from 'src/app/shared/account-journey/account-journey.component';
import { EmailConfirmationComponent } from './email-confirmation.component';

describe('EmailConfirmationComponent', () => {
  let fixture: ComponentFixture<EmailConfirmationComponent>;
  let component: EmailConfirmationComponent;
  const userServiceMock = {
    sendEmailConfirmationCode: jasmine.createSpy('sendEmailConfirmationCode').and.returnValue(
      of({ successMessage: 'Enviamos um código para o seu e-mail.' })
    ),
    confirmEmail: jasmine.createSpy('confirmEmail').and.returnValue(of({
      value: { authenticated: true, accessToken: 'token-after-confirmation' }
    })),
    confirmEmailLink: jasmine.createSpy('confirmEmailLink').and.returnValue(of({
      value: { authenticated: true, accessToken: 'token-after-confirmation' }
    })),
  };
  const browserStorageMock = {
    getSessionItem: jasmine.createSpy('getSessionItem').and.returnValue(null),
    setSessionItem: jasmine.createSpy('setSessionItem'),
    removeSessionItem: jasmine.createSpy('removeSessionItem'),
  };
  const platformMock = {
    getUrlFragment: jasmine.createSpy('getUrlFragment').and.returnValue(''),
    clearUrlFragment: jasmine.createSpy('clearUrlFragment'),
  };

  beforeEach(async () => {
    browserStorageMock.getSessionItem.and.returnValue(null);
    platformMock.getUrlFragment.and.returnValue('');
    await TestBed.configureTestingModule({
      declarations: [EmailConfirmationComponent, AccountJourneyComponent],
      imports: [ReactiveFormsModule, RouterTestingModule],
      providers: [
        { provide: UserService, useValue: userServiceMock },
        { provide: BrowserStorageService, useValue: browserStorageMock },
        { provide: PlatformService, useValue: platformMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EmailConfirmationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('keeps the code field unavailable until the person asks to send it', () => {
    expect(component.codeControl.disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Envie o código acima para liberar este campo.');
    expect(fixture.nativeElement.textContent).toContain('Confirmar e entrar');
    expect(fixture.nativeElement.textContent).toContain('Etapa 2 de 2');
    expect(fixture.nativeElement.textContent).not.toContain('Sua conta está criada');
  });

  it('uses the e-mail retained for confirmation instead of asking for it again', () => {
    browserStorageMock.getSessionItem.and.returnValue('pessoa@exemplo.com');
    fixture.destroy();
    fixture = TestBed.createComponent(EmailConfirmationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.emailControl.value).toBe('pessoa@exemplo.com');
    expect(component.hasKnownEmail).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Enviamos o código para');
    expect(fixture.nativeElement.querySelector('#confirmation-email')).toBeNull();
  });

  it('starts the first delivery on arrival and begins the resend countdown immediately', () => {
    const router = TestBed.inject(Router);
    spyOn(router, 'getCurrentNavigation').and.returnValue({
      extras: { state: { email: 'pessoa@exemplo.com', sendConfirmationCode: true } }
    } as any);
    fixture.destroy();
    fixture = TestBed.createComponent(EmailConfirmationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(userServiceMock.sendEmailConfirmationCode).toHaveBeenCalledWith('pessoa@exemplo.com');
    expect(component.hasSentCode).toBeTrue();
    expect(component.codeControl.enabled).toBeTrue();
    expect(component.resendCooldownSeconds).toBe(30);
    expect(browserStorageMock.setSessionItem).toHaveBeenCalledWith(
      PENDING_EMAIL_CONFIRMATION_SENT_AT_KEY,
      jasmine.any(String)
    );
    expect(fixture.nativeElement.textContent).toContain('Procure o código de 6 dígitos no seu e-mail. Pode levar alguns instantes.');
    expect(fixture.nativeElement.textContent).toContain('Enviar outro código (30s)');
  });

  it('restores the resend countdown after a reload without sending a second code', () => {
    userServiceMock.sendEmailConfirmationCode.calls.reset();
    browserStorageMock.getSessionItem.and.callFake((key: string) => {
      if (key === PENDING_EMAIL_CONFIRMATION_EMAIL_KEY) {
        return 'pessoa@exemplo.com';
      }
      if (key === PENDING_EMAIL_CONFIRMATION_SENT_AT_KEY) {
        return String(Date.now() - 5000);
      }
      return null;
    });
    fixture.destroy();
    fixture = TestBed.createComponent(EmailConfirmationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(userServiceMock.sendEmailConfirmationCode).not.toHaveBeenCalled();
    expect(component.hasSentCode).toBeTrue();
    expect(component.codeControl.enabled).toBeTrue();
    expect(component.resendCooldownSeconds).toBeGreaterThan(0);
    expect(component.resendCooldownSeconds).toBeLessThan(30);
  });

  it('enables code confirmation after the person sends a code', () => {
    component.emailControl.setValue('pessoa@exemplo.com');

    component.sendCode();
    fixture.detectChanges();

    expect(userServiceMock.sendEmailConfirmationCode).toHaveBeenCalledWith('pessoa@exemplo.com');
    expect(component.hasSentCode).toBeTrue();
    expect(component.codeControl.enabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Procure o código de 6 dígitos no seu e-mail. Ele vale por 24 horas.');
  });

  it('shows a temporary success message and waits 30 seconds before allowing another code', fakeAsync(() => {
    component.emailControl.setValue('pessoa@exemplo.com');

    component.sendCode();
    fixture.detectChanges();

    const sendButton = fixture.nativeElement.querySelector('.email-confirmation__card button') as HTMLButtonElement;
    expect(component.resendCooldownSeconds).toBe(30);
    expect(sendButton.disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Procure o código de 6 dígitos no seu e-mail.');
    expect(fixture.nativeElement.textContent).toContain('Enviar outro código (30s)');

    tick(1000);
    expect(component.resendCooldownSeconds).toBe(29);

    tick(29000);
    expect(component.resendCooldownSeconds).toBe(0);

    tick(4000);
    expect(component.isSendFeedbackVisible).toBeFalse();
    tick(300);
    expect(component.sendFeedback).toBe('');
  }));

  it('takes the person straight to the showcase after the code creates a session', () => {
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate');
    component.emailControl.setValue('pessoa@exemplo.com');
    component.codeControl.enable();
    component.codeControl.setValue('123456');
    component.hasSentCode = true;

    component.confirmCode();

    expect(userServiceMock.confirmEmail).toHaveBeenCalledWith('pessoa@exemplo.com', '123456');
    expect(browserStorageMock.removeSessionItem).toHaveBeenCalledWith(PENDING_EMAIL_CONFIRMATION_EMAIL_KEY);
    expect(browserStorageMock.removeSessionItem).toHaveBeenCalledWith(PENDING_EMAIL_CONFIRMATION_SENT_AT_KEY);
    expect(navigate).toHaveBeenCalledWith(['/']);
  });

  it('keeps the link harmless until the person explicitly confirms the account', () => {
    userServiceMock.confirmEmailLink.calls.reset();
    platformMock.clearUrlFragment.calls.reset();
    platformMock.getUrlFragment.and.returnValue('#token=' + 'a'.repeat(43));
    fixture.destroy();
    fixture = TestBed.createComponent(EmailConfirmationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.activationToken).toBe('a'.repeat(43));
    expect(platformMock.clearUrlFragment).toHaveBeenCalled();
    expect(userServiceMock.confirmEmailLink).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Confirmar minha conta');

    component.confirmLink();

    expect(userServiceMock.confirmEmailLink).toHaveBeenCalledWith('a'.repeat(43));
  });
});
