import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';

import { UserService } from 'src/app/core/services/user/user.service';
import { AccountJourneyComponent } from 'src/app/shared/account-journey/account-journey.component';
import { EmailConfirmationComponent } from './email-confirmation.component';

describe('EmailConfirmationComponent', () => {
  let fixture: ComponentFixture<EmailConfirmationComponent>;
  let component: EmailConfirmationComponent;
  const userServiceMock = {
    sendEmailConfirmationCode: jasmine.createSpy('sendEmailConfirmationCode').and.returnValue(
      of({ successMessage: 'Enviamos um código para o seu e-mail.' })
    ),
    confirmEmail: jasmine.createSpy('confirmEmail'),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [EmailConfirmationComponent, AccountJourneyComponent],
      imports: [ReactiveFormsModule, RouterTestingModule],
      providers: [{ provide: UserService, useValue: userServiceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(EmailConfirmationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('keeps the code field unavailable until the person asks to send it', () => {
    expect(component.codeControl.disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Envie o código acima para liberar este campo.');
  });

  it('enables code confirmation after the person sends a code', () => {
    component.emailControl.setValue('pessoa@exemplo.com');

    component.sendCode();
    fixture.detectChanges();

    expect(userServiceMock.sendEmailConfirmationCode).toHaveBeenCalledWith('pessoa@exemplo.com');
    expect(component.hasSentCode).toBeTrue();
    expect(component.codeControl.enabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Código enviado. Ele vale por 10 minutos.');
  });
});
