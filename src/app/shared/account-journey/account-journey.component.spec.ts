import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AccountJourneyComponent } from './account-journey.component';

describe('AccountJourneyComponent', () => {
  let fixture: ComponentFixture<AccountJourneyComponent>;
  let component: AccountJourneyComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AccountJourneyComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AccountJourneyComponent);
    component = fixture.componentInstance;
  });

  it('makes the first step active by default', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Etapa 1 de 3');
    expect(fixture.nativeElement.querySelectorAll('.is-active').length).toBe(1);
  });

  it('marks previous steps as complete', () => {
    component.currentStep = 3;
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Etapa 3 de 3');
    expect(fixture.nativeElement.querySelectorAll('.is-complete').length).toBe(2);
  });
});
