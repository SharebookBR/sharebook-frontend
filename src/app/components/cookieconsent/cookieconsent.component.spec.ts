import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { RouterTestingModule } from '@angular/router/testing';

import { BrowserStorageService } from '../../core/services/platform/browser-storage.service';
import { CookieConsentComponent } from './cookieconsent.component';

describe('CookieConsentComponent', () => {
  let component: CookieConsentComponent;
  let fixture: ComponentFixture<CookieConsentComponent>;
  let storage: jasmine.SpyObj<BrowserStorageService>;

  async function create(platformId: 'browser' | 'server', savedStatus: string | null): Promise<void> {
    storage = jasmine.createSpyObj<BrowserStorageService>('BrowserStorageService', ['getItem', 'setItem']);
    storage.getItem.and.returnValue(savedStatus);

    await TestBed.configureTestingModule({
      declarations: [CookieConsentComponent],
      imports: [RouterTestingModule],
      providers: [
        { provide: PLATFORM_ID, useValue: platformId },
        { provide: BrowserStorageService, useValue: storage },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CookieConsentComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  it('shows the banner in the browser only when no dismissal was saved', async () => {
    await create('browser', null);

    expect(storage.getItem).toHaveBeenCalledWith('cookieconsent_status');
    expect(component.consentHide).toBeFalse();
  });

  it('keeps the banner hidden during SSR and does not access localStorage', async () => {
    await create('server', null);

    expect(storage.getItem).not.toHaveBeenCalled();
    expect(component.consentHide).toBeTrue();
  });

  it('persists dismissal when the person accepts', async () => {
    await create('browser', null);

    (fixture.nativeElement.querySelector('.btnaccept') as HTMLButtonElement).click();

    expect(storage.setItem).toHaveBeenCalledWith('cookieconsent_status', 'true');
    expect(component.consentHide).toBeTrue();
  });

  it('persists dismissal when the person closes the banner', async () => {
    await create('browser', null);

    (fixture.nativeElement.querySelector('.btnclose') as HTMLButtonElement).click();

    expect(storage.setItem).toHaveBeenCalledWith('cookieconsent_status', 'true');
    expect(component.consentHide).toBeTrue();
  });
});
