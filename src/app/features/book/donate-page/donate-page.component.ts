import { DatePipe, ViewportScroller } from '@angular/common';
import { Component, OnInit, OnDestroy, ViewChild, AfterViewInit, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';
import { BehaviorSubject, Subject } from 'rxjs';
import { takeUntil, finalize } from 'rxjs/operators';

import { BookService } from 'src/app/features/book/services/book.service';
import { ConfettiService } from 'src/app/core/services/confetti/confetti.service';
import { MatTableDataSource } from '@angular/material/table';
import { MatSort } from '@angular/material/sort';
import { MatDialog } from '@angular/material/dialog';
import { DonateComponent } from '../donate/donate.component';
import { WinnerUsersComponent } from '../winner-users/winner-users.component';
import { Book } from 'src/app/features/book/book';
import { BookDonationStatus } from 'src/app/features/book/BookDonationStatus';
import { Requesters } from 'src/app/features/book/requesters';
import { UserInfo } from 'src/app/core/models/userInfo';
import { BookRequestStatus } from 'src/app/features/book/BookRequestStatus';
import { UserService } from 'src/app/core/services/user/user.service';
import { ChangeBookStatusDialogComponent } from '../change-book-status-dialog/change-book-status-dialog.component';

@Component({
    selector: 'app-donate-page',
    templateUrl: './donate-page.component.html',
    styleUrls: ['./donate-page.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class DonatePageComponent implements OnInit, AfterViewInit, OnDestroy {
  public readonly BookDonationStatus = BookDonationStatus;
  public readonly BookRequestStatus = BookRequestStatus;

  private readonly _desktopColumns: string[] = ['requesterNickName', 'location', 'totalBooksWon', 'totalBooksDonated', 'requestText', 'action'];
  displayedColumns: string[] = this._desktopColumns;

  donateUsers = new MatTableDataSource<Requesters>();
  public isLoadingSubject = new BehaviorSubject<boolean>(false);
  public isLoading$ = this.isLoadingSubject.asObservable();
  @ViewChild(MatSort) sort: MatSort;
  returnUrl: string;
  formGroup: UntypedFormGroup;
  bookSlug: string;
  book: Book = new Book();
  chooseDateFormated: string | null;
  warningMessage: string;
  showWarning = false;
  showWarningWinnerChoosed = false;

  winnerSelected = false;
  selectedWinnerNickname = '';
  selectedWinner: UserInfo | null = null;
  donorFirstName = '';
  confettiActive = false;
  isAdmin = false;

  private _destroySubscribes$ = new Subject<void>();

  constructor(
    private _activatedRoute: ActivatedRoute,
    private _router: Router,
    private _scBook: BookService,
    public dialog: MatDialog,
    private _formBuilder: UntypedFormBuilder,
    private _confetti: ConfettiService,
    private _viewportScroller: ViewportScroller,
    private _userService: UserService
  ) {
    this.formGroup = _formBuilder.group({
      myNote: ['', [Validators.required]]
    });
  }

  ngOnInit() {
    this._activatedRoute.params
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe(param => (this.bookSlug = param.id));

    this.returnUrl = this._activatedRoute.snapshot.queryParams['returnUrl'] || '/panel';
    this._userService.getProfile()
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe(profile => this.isAdmin = profile?.profile === 'Administrator');
    this.loadBook();
  }

  ngAfterViewInit(): void {
    this.donateUsers.sort = this.sort;
  }

  onCustom(iconClicked: string, param: Requesters) {
    if (iconClicked === 'donate') {

      switch (this.book.status) {
        case BookDonationStatus.WAITING_APPROVAL:
          alert(`Aguarde a aprovação dessa doação.`);
          return;
        case BookDonationStatus.AVAILABLE:
          alert(`Aguarde a data de decisão.`);
          return;

        // BookDonationStatus.WAITING_DECISION >> não precisa de aviso.
        // é a hora de escolher quem vai receber.

        case BookDonationStatus.WAITING_SEND:
        case BookDonationStatus.SENT:
        case BookDonationStatus.RECEIVED:
          alert(`Você já escolheu quem vai receber.`);
          return;

        case BookDonationStatus.CANCELED:
          alert(`Essa doação foi cancelada. =(`);
          return;
      }

      const modalRef = this.dialog.open(DonateComponent, {
        width: 'min(92vw, 560px)',
        maxWidth: '92vw',
        maxHeight: '90vh',
        autoFocus: false,
        panelClass: 'sharebook-mobile-dialog'
      });

      modalRef.componentInstance.bookId = this.book.id;
      modalRef.componentInstance.userId = param.userId;
      modalRef.componentInstance.userNickName = (param.requesterNickName === null) ? '' : param.requesterNickName;

      modalRef.afterClosed().subscribe(result => {
        if (result) {
          this.selectedWinnerNickname = param.requesterNickName || '';
          this.winnerSelected = true;
          this.confettiActive = true;
          this.loadWinnerInfo();
          this.scrollToTop();
        }
      });
    }
  }

  back() {
    this._router.navigate([this.returnUrl]);
  }

  changeStatus() {
    const modalRef = this.dialog.open(ChangeBookStatusDialogComponent, {
      width: 'min(92vw, 560px)',
      maxWidth: '92vw',
      maxHeight: '90vh',
      autoFocus: false,
      panelClass: 'sharebook-mobile-dialog',
      data: {
        bookId: this.book.id,
        bookTitle: this.book.title,
        currentStatus: this.book.status,
        allowedNewStatuses: [BookDonationStatus.WAITING_DECISION]
      }
    });

    modalRef.afterClosed().subscribe(result => {
      if (!result) return;

      this.winnerSelected = false;
      this.selectedWinner = null;
      this.selectedWinnerNickname = '';
      this.showWarningWinnerChoosed = false;
      this._confetti.stop();
      this.confettiActive = false;
      this.loadBook();
    });
  }


  loadBook() {
    this._scBook
      .getBySlug(this.bookSlug)
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe(
        (book) => {
          this.book = book;
          this.loadRequestersList();
          this.chooseDateFormated = new DatePipe('en-US').transform(book.chooseDate, 'dd/MM/yyyy');

          switch (book.status) {
            case BookDonationStatus.WAITING_APPROVAL:
              this.showWarning = true;
              this.warningMessage = `Aguarde a aprovação dessa doação.`;
              break;
            case BookDonationStatus.AVAILABLE:
              this.showWarning = true;
              this.warningMessage = `Aguarde a data de decisão para escolher quem vai receber, em ${this.chooseDateFormated}.`;
              break;

            // BookDonationStatus.WAITING_DECISION >> não precisa de aviso.
            // é a hora de escolher quem vai receber.

            case BookDonationStatus.WAITING_SEND:
            case BookDonationStatus.SENT:
            case BookDonationStatus.RECEIVED:
              this.showWarningWinnerChoosed = true;
              break;

            case BookDonationStatus.CANCELED:
              this.showWarning = true;
              this.warningMessage = `Essa doação foi cancelada. =(`;
              break;
          }
        });
  }

  loadRequestersList() {
    this.isLoadingSubject.next(true);
    this._scBook.getRequestersList(this.book.id)
      .pipe(
        takeUntil(this._destroySubscribes$),
        finalize(() => this.isLoadingSubject.next(false)))
      .subscribe(resp => {
        this.donateUsers.data = resp;
      });
  }

  loadWinnerInfo() {
    this._scBook.getMainUsers(this.book.id)
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe(resp => {
        this.donorFirstName = this.getFirstName(resp.donor?.name || this.book.donor?.displayName);
        this.selectedWinner = resp.winners?.[0];
      });
  }

  toggleConfetti() {
    if (this.confettiActive) {
      this._confetti.stop();
    } else {
      this._confetti.start();
    }
    this.confettiActive = !this.confettiActive;
  }

  getRowClass(row: Requesters): string {
    switch (row.status) {
      case BookRequestStatus.CANCELED: return 'row-canceled';
      case BookRequestStatus.DONATED: return 'row-winner';
      default: return '';
    }
  }

  showWinnerInfo(): void {
    const modalRef = this.dialog.open(WinnerUsersComponent, {
      width: 'min(92vw, 760px)',
      maxWidth: '92vw',
      maxHeight: '90vh',
      autoFocus: false,
      panelClass: 'sharebook-mobile-dialog'
    });
    modalRef.componentInstance.bookId = this.book.id;
    modalRef.componentInstance.bookTitle = this.book.title;
    modalRef.componentInstance.bookSlug = this.book.slug;
  }

  getWhatsAppLink(phone: string): string | null {
    if (!phone) return null;
    const digits = phone.replace(/\D/g, '');
    const number = digits.startsWith('55') ? digits : `55${digits}`;
    const message = [
      `Olá! Meu nome é ${this.donorFirstName} e doei o livro "${this.book.title}" pelo Sharebook.`,
      'Dentre muitas solicitações, você foi escolhida para receber o livro. Parabéns!',
      'Vou enviar ainda esta semana.'
    ].join('\n\n');
    return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
  }

  public doFilter = (value: string) => {
    this.donateUsers.filter = value.trim().toLocaleLowerCase();
  }

  ngOnDestroy() {
    this._confetti.stop();
    this._destroySubscribes$.next();
    this._destroySubscribes$.complete();
  }

  private scrollToTop(): void {
    this._viewportScroller.scrollToPosition([0, 0]);
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }

  private getFirstName(name: string | undefined): string {
    return (name || '').trim().split(/\s+/)[0] || '';
  }
}
