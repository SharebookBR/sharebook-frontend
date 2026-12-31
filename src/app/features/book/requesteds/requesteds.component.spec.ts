import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';
import { ToastrService } from 'ngx-toastr';

import { RequestedsComponent } from './requesteds.component';
import { BookService } from 'src/app/features/book/services/book.service';
import { DonorModalComponent } from '../donor-modal/donor-modal.component';
import { Router } from '@angular/router';
import { APP_CONFIG } from 'src/app/app-config.module';

describe('RequestedsComponent', () => {
  let component: RequestedsComponent;
  let fixture: ComponentFixture<RequestedsComponent>;
  let dialog: MatDialog;
  const routerMock = { navigate: jasmine.createSpy('navigate') };

  const bookServiceMock = {
    getRequestedBooks: () => of({ items: [] }),
    getMyEbookDownloadsSummary: () => of({ booksDownloaded: 0, items: [] }),
    cancelRequest: () => of({}),
    markAsDelivered: () => of({}),
  };

  const toastrMock = {
    success: jasmine.createSpy('success'),
    info: jasmine.createSpy('info'),
    error: jasmine.createSpy('error'),
  };

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [RequestedsComponent],
      imports: [MatDialogModule, NoopAnimationsModule],
      providers: [
        { provide: BookService, useValue: bookServiceMock },
        { provide: ToastrService, useValue: toastrMock },
        { provide: Router, useValue: routerMock },
        { provide: APP_CONFIG, useValue: { apiEndpoint: 'https://api.sharebook.com.br/api' } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RequestedsComponent);
    component = fixture.componentInstance;
    dialog = TestBed.inject(MatDialog);
    spyOn(dialog, 'open').and.returnValue({ componentInstance: {} } as any);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should open donor modal when action is verDoador', () => {
    component.onCustomActionColum('verDoador', {
      bookId: 'book-id',
      title: 'Livro X',
    } as any);

    expect(dialog.open).toHaveBeenCalledWith(DonorModalComponent, jasmine.objectContaining({ panelClass: 'sharebook-mobile-dialog' }));
  });

  it('should return tracking number only when status is Donated', () => {
    const donatedItem = { status: 'Donated', trackingNumber: 'BR123456789' } as any;
    const pendingItem = { status: 'Requested', trackingNumber: 'BR000000000' } as any;

    expect(component.getTrackingNumber(donatedItem)).toBe('BR123456789');
    expect(component.getTrackingNumber(pendingItem)).toBeNull();
  });

  it('should build the thumbnail URL from the request image metadata', () => {
    expect(component.getThumbnailUrl({ imageSlug: 'livro-teste.jpg', imageVersion: 4 } as any))
      .toBe('https://api.sharebook.com.br/Images/Books/Thumbs/livro-teste.webp?v=4');
  });

  it('should use a compact status label inside request cards', () => {
    expect(component.getStatusBadgeLabel('WaitingAction')).toBe('Aguardando decisão');
    expect(component.getStatusBadgeLabel('Donated')).toBe('Ganhou');
  });

  it('shows a choice date as overdue only after the expected date has passed', () => {
    expect(component.isAwaitingDecision('WaitingAction')).toBeTrue();
    expect(component.isAwaitingDecision('Denied')).toBeFalse();
    expect(component.isChoiceDateOverdue('2000-01-01T00:00:00Z')).toBeTrue();
    expect(component.isChoiceDateOverdue('2099-01-01T00:00:00Z')).toBeFalse();
    expect(component.isChoiceDateOverdue(null)).toBeFalse();
  });

  it('should filter downloaded ebooks independently from physical requests', () => {
    component.downloadedEbooks = [
      { id: 'ebook-1', title: 'Drácula', author: 'Bram Stoker', slug: 'dracula', imageSlug: 'dracula.jpg', imageVersion: 1 },
      { id: 'ebook-2', title: 'Carmilla', author: 'Sheridan Le Fanu', slug: 'carmilla', imageSlug: 'carmilla.jpg', imageVersion: 1 },
    ];

    component.setFilter('downloads');
    component.doFilter('carmilla');

    expect(component.selectedFilter).toBe('downloads');
    expect(component.filteredDownloadedEbooks.map(ebook => ebook.title)).toEqual(['Carmilla']);
    expect(component.requestedBooks.data).toEqual([]);
  });

  it('should not expose logistics actions for an extra donated request', () => {
    const extraWinner = { status: 'DonatedExtra', bookStatus: 'Received', trackingNumber: 'BR123456789' } as any;

    expect(component.isDonated(extraWinner.status)).toBeTrue();
    expect(component.getTrackingNumber(extraWinner)).toBeNull();
    expect(component.showLogistics(extraWinner)).toBeFalse();
    expect(component.canTalkToDonor(extraWinner)).toBeFalse();
    expect(component.canMarkAsReceived(extraWinner)).toBeFalse();
  });

  it('should route an extra winner to contact the administration', () => {
    component.contactAdministration({ title: 'Livro X' } as any);

    expect(routerMock.navigate).toHaveBeenCalledWith(['/contact-us'], {
      queryParams: { message: 'Ganhei "Livro X" pela entrega especial e preciso de ajuda.' }
    });
  });

  it('should return null when donated request has empty tracking number', () => {
    const donatedWithoutTracking = { status: 'Donated', trackingNumber: '   ' } as any;

    expect(component.getTrackingNumber(donatedWithoutTracking)).toBeNull();
  });

  it('should allow mark as received when donated and not received yet', () => {
    expect(component.canMarkAsReceived({ status: 'Donated', bookStatus: 'Sent' } as any)).toBeTrue();
    expect(component.canMarkAsReceived({ status: 'Donated', bookStatus: 'Received' } as any)).toBeFalse();
    expect(component.canMarkAsReceived({ status: 'WaitingAction', bookStatus: 'Sent' } as any)).toBeFalse();
  });
  it('only offers cancellation while the request and donation are both open', () => {
    for (const bookStatus of ['Available', 'AwaitingDonorDecision']) {
      expect(component.canCancelRequest({ status: 'WaitingAction', bookStatus } as any)).toBeTrue();
    }
    for (const bookStatus of ['WaitingSend', 'Sent', 'Received', 'Canceled']) {
      const staleRequest = { status: 'WaitingAction', bookStatus } as any;
      expect(component.canCancelRequest(staleRequest)).toBeFalse();
      expect(component.isClosedDonation(staleRequest)).toBeTrue();
    }
    expect(component.canCancelRequest({ status: 'Canceled', bookStatus: 'Available' } as any)).toBeFalse();
    expect(component.isClosedDonation({ status: 'Donated', bookStatus: 'Received' } as any)).toBeFalse();
  });

  it('should render canceled status badge with danger colors', () => {
    expect(component.getStatusBadgeBackgroundColor('Canceled')).toBe('#dc3545');
    expect(component.getStatusBadgeTextColor('Canceled')).toBe('#fff');
  });

  it('should render refused status badge with soft pink colors', () => {
    expect(component.getStatusBadgeBackgroundColor('Denied')).toBe('#f8bfd2');
    expect(component.getStatusBadgeTextColor('Denied')).toBe('#7a284b');
  });
});
