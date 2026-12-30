import { Component, OnInit, OnDestroy, Inject, ChangeDetectionStrategy } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, finalize, takeUntil, catchError } from 'rxjs/operators';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';

import { AppConfig, APP_CONFIG } from 'src/app/app-config.module';
import { BookService } from 'src/app/features/book/services/book.service';
import { ConfirmationDialogComponent } from 'src/app/core/directives/confirmation-dialog/confirmation-dialog.component';
import { BookDonationStatus } from 'src/app/features/book/BookDonationStatus';
import { AdminNotesComponent } from '../admin-notes/admin-notes.component';
import { TrackingComponent } from '../tracking/tracking.component';
import { MainUsersComponent } from '../main-users/main-users.component';
import { getStatusDescription } from 'src/app/features/book/getStatusDescription';
import { BookVMItem } from 'src/app/features/book/bookVMItem';
import { AdminBookList } from 'src/app/features/book/adminBookList';
import { AdminBookSummary } from 'src/app/features/book/adminBookSummary';
import { RejectDonationDialogComponent } from '../reject-donation-dialog/reject-donation-dialog.component';
import { ApproveDonationDialogComponent } from '../approve-donation-dialog/approve-donation-dialog.component';
import { ChangeBookStatusDialogComponent } from '../change-book-status-dialog/change-book-status-dialog.component';
import { CancelDonationDialogComponent } from '../cancel-donation-dialog/cancel-donation-dialog.component';
import {
  DonationCardAction,
  DonationCardDetail,
  DonationCardViewModel,
} from 'src/app/shared/donation-card/donation-card.component';
import { buildDonationCardTimeline } from 'src/app/shared/donation-card/donation-card-timeline';

type AdminBooksFilter = 'all' | 'needsAction' | 'shipping' | 'finished' | 'ebooks' | 'physical' | 'available' | 'scheduled';

@Component({
    selector: 'app-list',
    templateUrl: './list.component.html',
    styleUrls: ['./list.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ListComponent implements OnInit, OnDestroy {
  public readonly BookDonationStatus = BookDonationStatus;
  pagedBooks: BookVMItem[] = [];
  statusSearchValues: { value: string; title: string }[] = [];
  selectedFilter: AdminBooksFilter = 'needsAction';
  statusFilter = '';
  searchTerm = '';
  private bookIdFilter?: string;
  currentPage = 1;
  pageSize = 24;
  totalItems = 0;
  summary: AdminBookSummary = this.createEmptySummary();
  readonly pageSizeOptions = [12, 24, 48, 96];

  private _destroySubscribes$ = new Subject<void>();
  private _searchInput$ = new Subject<string>();
  public isLoadingSubject = new BehaviorSubject<boolean>(false);
  public isLoading$ = this.isLoadingSubject.asObservable();

  constructor(
    private _scBook: BookService,
    private _router: Router,
    private _activatedRoute: ActivatedRoute,
    private _toastr: ToastrService,
    public dialog: MatDialog,
    @Inject(APP_CONFIG) public config: AppConfig
  ) {}

  loadBooks() {
    this.isLoadingSubject.next(true);
    this._scBook
      .getAdminBooks(this.currentPage, this.pageSize, this.searchTerm, this.statusFilter, this.selectedFilter, undefined, this.bookIdFilter)
      .pipe(
        takeUntil(this._destroySubscribes$),
        finalize(() => this.isLoadingSubject.next(false)),
        catchError(() => {
          this._toastr.error('Não foi possível carregar os livros agora.');
          return of<AdminBookList | null>(null);
        })
      )
      .subscribe((resp) => {
        if (!resp) {
          return;
        }
        this.pagedBooks = resp.items || [];
        this.summary = resp.summary || this.createEmptySummary();
        this.totalItems = resp.totalItems || 0;
        this.currentPage = resp.page || 1;
        this.pageSize = resp.itemsPerPage || this.pageSize;
      });
  }

  ngOnInit() {
    this._searchInput$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        takeUntil(this._destroySubscribes$)
      )
      .subscribe((value) => {
        this.searchTerm = value;
        this.currentPage = 1;
        this.loadBooks();
      });

    Object.keys(BookDonationStatus).forEach((key) => {
      this.statusSearchValues.push({
        value: BookDonationStatus[key],
        title: getStatusDescription(BookDonationStatus[key]),
      });
    });

    this.bookIdFilter = this._activatedRoute.snapshot.queryParamMap.get('bookId') || undefined;
    if (this.bookIdFilter) {
      this.selectedFilter = 'all';
      this.statusFilter = '';
    }

    this.loadBooks();
  }

  onCustom(iconClicked: string, param: BookVMItem) {
    switch (iconClicked) {
      case 'cancelDonation': {
        // chamada do modal de confirmação antes de efetuar a ação do btnCancelDonation
        if (param.status === BookDonationStatus.RECEIVED || param.status === BookDonationStatus.CANCELED) {
          alert(`Não é possível cancelar essa doação com status = ${param.status}`);
          return;
        }

        const modalRef = this.dialog.open(CancelDonationDialogComponent, {
          width: 'min(92vw, 560px)',
          maxWidth: '92vw',
          autoFocus: true,
          panelClass: 'sharebook-mobile-dialog',
          data: {
            bookId: param.id,
            bookTitle: param.title,
            isEbook: this.isEbook(param),
            hasInterestedPeople: (param.totalInterested || 0) > 0,
          },
        });

        modalRef.afterClosed().pipe(takeUntil(this._destroySubscribes$)).subscribe((result) => {
          if (result) {
            this._toastr.success(this.isEbook(param) ? 'Livro digital retirado da vitrine.' : 'Doação cancelada com sucesso.');
            this.reloadData();
          }
        });

        break;
      }
      case 'donate': {
        this._router.navigate([`book/donate/${param.slug}`], {
          queryParams: {
            returnUrl: this._activatedRoute.snapshot.url.join('/'),
          },
        });

        break;
      }
      case 'edit': {
        this._router.navigate([`book/form/${param.id}`]);
        break;
      }
      case 'adminNotes': {
        const modalRef = this.dialog.open(AdminNotesComponent, {
          width: 'min(92vw, 720px)',
          maxWidth: '92vw',
          panelClass: 'sharebook-mobile-dialog'
        });

        modalRef.afterClosed().subscribe((result) => {
          if (result) this.reloadData();
        });

        modalRef.componentInstance.bookId = param.id;
        modalRef.componentInstance.bookTitle = param.title;
        modalRef.componentInstance.adminNotes = param.adminNotes === null ? '' : param.adminNotes;
        break;
      }
      case 'openPdf': {
        window.open(this.getPdfUrl(param), '_blank');
        break;
      }
      case 'trackNumber': {
        if (param.status !== BookDonationStatus.WAITING_SEND && param.status !== BookDonationStatus.SENT) {
          alert(
            `Não é possível informar o código de rastreio agora.\nStatus necessário: ${BookDonationStatus.WAITING_SEND} ou ${BookDonationStatus.SENT}.\nStatus atual: ${param.status}`
          );
          return;
        }

        const modalRef = this.dialog.open(TrackingComponent, {
          width: 'min(92vw, 560px)',
          maxWidth: '92vw',
          maxHeight: '90vh',
          autoFocus: false,
          panelClass: 'sharebook-mobile-dialog'
        });

        modalRef.afterClosed().subscribe((result) => {
          if (result) this.reloadData();
        });

        modalRef.componentInstance.bookId = param.id;
        modalRef.componentInstance.bookTitle = param.title;
        modalRef.componentInstance.trackingNumber = param.trackingNumber;

        break;
      }
      case 'changeStatus': {
        const allowedNewStatuses = this.getAllowedNewStatuses(param);
        if (allowedNewStatuses.length === 0) return;

        const modalRef = this.dialog.open(ChangeBookStatusDialogComponent, {
          width: 'min(92vw, 560px)',
          maxWidth: '92vw',
          maxHeight: '90vh',
          autoFocus: false,
          panelClass: 'sharebook-mobile-dialog',
          data: {
            bookId: param.id,
            bookTitle: param.title,
            currentStatus: param.status,
            allowedNewStatuses
          }
        });

        modalRef.afterClosed().subscribe((result) => {
          if (result) this.reloadData();
        });
        break;
      }
      case 'showUsersInfo': {
        const modalRef = this.dialog.open(MainUsersComponent, {
          width: 'min(92vw, 760px)',
          maxWidth: '92vw',
          maxHeight: '90vh',
          autoFocus: false,
          panelClass: 'sharebook-mobile-dialog'
        });
        modalRef.componentInstance.bookId = param.id;
        modalRef.componentInstance.bookTitle = param.title;
        break;
      }
      case 'renewChooseDate': {
        if (param.status !== BookDonationStatus.WAITING_DECISION) {
          alert(
            `Não é possível renovar esta doação agora.\nStatus necessário: ${BookDonationStatus.WAITING_DECISION}.\nStatus atual: ${param.status}`
          );
          return;
        }

        const chooseDate = Math.floor(new Date(param.chooseDate).getTime() / (3600 * 24 * 1000));
        const todayDate = Math.floor(new Date().getTime() / (3600 * 24 * 1000));

        if (!chooseDate || chooseDate - todayDate > 0) {
          alert('Aguarde a data de escolha!');
        } else {
          const modalRef = this.dialog.open(ConfirmationDialogComponent, {
            data: {
              title: 'Atenção!',
              message: 'Confirma a renovação da data de doação?',
              btnOkText: 'Confirmar',
              btnCancelText: 'Cancelar',
            },
          });

          modalRef.afterClosed().subscribe((result) => {
            if (result) {
              this._scBook
                .renewChooseDate(param.id)
                .pipe(takeUntil(this._destroySubscribes$))
                .subscribe(
                  () => {
                    this._toastr.success('Doação renovada com sucesso.');
                    this.reloadData();
                  },
                  (error) => {
                    console.error('Erro ao renovar data de escolha:', error);
                    const errorMessage = error?.error?.messages?.join(' ') || error?.message || 'Erro inesperado.';
                    this._toastr.error(errorMessage);
                  }
                );
            }
          });
        }

        break;
      }
    }
  }

  public getTranslatedStatusDescription(status: string): string {
    return getStatusDescription(status);
  }

  public getTextColor(status) {
    switch (status) {
      case BookDonationStatus.AVAILABLE:
      case BookDonationStatus.RECEIVED:
        return '#28a745';
      case BookDonationStatus.CANCELED:
      case BookDonationStatus.WAITING_DECISION:
        return 'red';
      default:
        return '#444444';
    }
  }

  public getStatusBadgeClass(status: string): string {
    switch (status) {
      case BookDonationStatus.AVAILABLE:
      case BookDonationStatus.RECEIVED:
        return 'status-badge status-success';
      case BookDonationStatus.CANCELED:
        return 'status-badge status-danger';
      case BookDonationStatus.WAITING_DECISION:
        return 'status-badge status-warning';
      case BookDonationStatus.WAITING_SEND:
      case BookDonationStatus.SENT:
        return 'status-badge status-info';
      case BookDonationStatus.WAITING_APPROVAL:
      case BookDonationStatus.SCHEDULED:
        return 'status-badge status-neutral';
      default:
        return 'status-badge status-neutral';
    }
  }

  reloadData() {
    this.loadBooks();
  }

  public doFilter = (value: string) => {
    this.searchTerm = (value || '').trim();
    this._searchInput$.next(this.searchTerm);
  };

  ngOnDestroy() {
    this._destroySubscribes$.next();
    this._destroySubscribes$.complete();
  }

  searchByStatus(status: string) {
    this.statusFilter = (status || '').trim();
    this.currentPage = 1;
    this.loadBooks();
  }

  search(searchStr: string) {
    this.doFilter(searchStr);
  }

  public setFilter(filter: AdminBooksFilter): void {
    this.selectedFilter = filter;
    this.currentPage = 1;
    this.loadBooks();
  }

  public isEbook(book: BookVMItem): boolean {
    return (book.type || '').toLowerCase() === 'eletronic';
  }

  public get needsActionCount(): number {
    return this.summary.needsAction || 0;
  }

  public get shippingCount(): number {
    return this.summary.shipping || 0;
  }

  public get finishedCount(): number {
    return this.summary.finished || 0;
  }

  public get totalFilteredBooks(): number {
    return this.totalItems;
  }

  public get totalPages(): number {
    return Math.max(Math.ceil(this.totalFilteredBooks / this.pageSize), 1);
  }

  public get paginationStart(): number {
    if (this.totalFilteredBooks === 0) {
      return 0;
    }

    return (this.currentPage - 1) * this.pageSize + 1;
  }

  public get paginationEnd(): number {
    if (this.totalFilteredBooks === 0) {
      return 0;
    }

    return Math.min(this.currentPage * this.pageSize, this.totalFilteredBooks);
  }

  public get visiblePages(): number[] {
    if (this.totalPages <= 5) {
      return Array.from({ length: this.totalPages }, (_, index) => index + 1);
    }

    const startPage = Math.max(1, Math.min(this.currentPage - 2, this.totalPages - 4));
    return Array.from({ length: 5 }, (_, index) => startPage + index);
  }

  public changePageSize(value: string): void {
    const nextPageSize = Number(value);

    if (!nextPageSize || nextPageSize === this.pageSize) {
      return;
    }

    this.pageSize = nextPageSize;
    this.currentPage = 1;
    this.loadBooks();
  }

  public goToPage(page: number): void {
    const nextPage = Math.min(Math.max(page, 1), this.totalPages);

    if (nextPage === this.currentPage) {
      return;
    }

    this.currentPage = nextPage;
    this.loadBooks();
  }

  public getPrimaryMetric(book: BookVMItem): string {
    if (this.isEbook(book)) {
      return `${book.downloadCount || 0} download(s)`;
    }

    if (!this.canShowInterestedCount(book)) {
      return 'Sem etapa pública de solicitações ainda';
    }

    return `${book.totalInterested || 0}`;
  }

  public isPhysical(book: BookVMItem): boolean {
    return (book.type || '').toLowerCase() === 'printed';
  }

  public canShowRequestLimit(book: BookVMItem): boolean {
    return this.isPhysical(book) &&
      book.status !== BookDonationStatus.WAITING_APPROVAL &&
      book.status !== BookDonationStatus.SCHEDULED &&
      Number.isFinite(book.maxRequestsPerBook) &&
      (book.maxRequestsPerBook || 0) > 0;
  }

  public getRequestCountLabel(book: BookVMItem): string {
    return `${this.getRequestCount(book)} de ${book.maxRequestsPerBook} solicitações`;
  }

  public getRequestPercentage(book: BookVMItem): number {
    const limit = book.maxRequestsPerBook || 0;
    if (!limit) {
      return 0;
    }

    return Math.min(Math.round((this.getRequestCount(book) / limit) * 100), 100);
  }

  public getRequestProgressPercentage(book: BookVMItem): number {
    return Math.min(Math.max(this.getRequestPercentage(book), 0), 100);
  }

  public getRequestProgressValue(book: BookVMItem): number {
    return Math.min(this.getRequestCount(book), book.maxRequestsPerBook || 0);
  }

  public getRequestAvailabilityLabel(book: BookVMItem): string {
    const remaining = (book.maxRequestsPerBook || 0) - this.getRequestCount(book);
    if (remaining <= 0) {
      return 'Limite atingido';
    }

    return remaining === 1 ? 'Resta 1 vaga' : `Restam ${remaining} vagas`;
  }

  public getRequestProgressAriaLabel(book: BookVMItem): string {
    return `${this.getRequestCountLabel(book)}; ${this.getRequestAvailabilityLabel(book)}`;
  }

  public getCard(book: BookVMItem): DonationCardViewModel {
    const details: DonationCardDetail[] = [];
    const footerDetails: DonationCardDetail[] = [];

    details.push({ label: 'Pessoa doadora', value: book.donor || '-' });

    if (this.canShowWinner(book)) {
      details.push({ label: 'Pessoa escolhida', value: book.winner });
    }

    if (!this.canShowRequestLimit(book) && book.status !== BookDonationStatus.SCHEDULED) {
      details.push({ label: 'Solicitações', icon: 'assignment', value: this.getPrimaryMetric(book) });
    }

    if (this.canShowTrackingInfo(book)) {
      details.push({ label: 'Código de rastreio', value: book.trackingNumber });
    }

    if (this.canShowReleaseInterest(book)) {
      footerDetails.push({ label: 'Notificações', icon: 'notifications', value: book.releaseInterestCount || 0 });
    }

    return {
      title: book.title,
      author: book.author,
      isDigital: this.isEbook(book),
      statusLabel: this.getTranslatedStatusDescription(book.status),
      statusClass: this.getStatusBadgeClass(book.status),
      releaseDate: book.status === BookDonationStatus.SCHEDULED ? book.releaseDate : undefined,
      decisionNotice: this.getDecisionNoticeLabel(book),
      timeline: buildDonationCardTimeline({
        creationDate: book.creationDate,
        approvedAt: book.approvedAt,
        chooseDate: book.chooseDate,
        releaseDate: book.releaseDate,
        isDigital: this.isEbook(book),
        isScheduled: book.status === BookDonationStatus.SCHEDULED,
      }),
      details,
      progress: this.canShowRequestLimit(book)
        ? {
            label: this.getRequestCountLabel(book),
            percentage: this.getRequestProgressPercentage(book),
            value: this.getRequestProgressValue(book),
            max: book.maxRequestsPerBook || 0,
            ariaLabel: this.getRequestProgressAriaLabel(book),
          }
        : undefined,
      footerDetails,
      actions: this.getCardActions(book),
    };
  }

  public onCardAction(actionId: string, book: BookVMItem): void {
    if (actionId === 'approve') {
      this.openApproveDonationDialog(book);
      return;
    }

    if (actionId === 'reject') {
      this.openRejectDonationDialog(book);
      return;
    }

    this.onCustom(actionId, book);
  }

  private getCardActions(book: BookVMItem): DonationCardAction[] {
    const actions: DonationCardAction[] = [];

    if (this.canApproveDonation(book)) {
      actions.push({ id: 'approve', label: 'Aprovar', icon: 'check_circle', variant: 'success' });
    }

    if (this.canRejectDonation(book)) {
      actions.push({ id: 'reject', label: 'Reprovar', icon: 'block', variant: 'danger' });
    }

    actions.push({ id: 'edit', label: 'Editar', icon: 'edit_note', variant: 'primary' });

    if (this.canShowPrimaryAction(book)) {
      actions.push({
        id: 'donate',
        label: this.getPrimaryActionLabel(book),
        icon: this.getPrimaryActionIcon(book),
        variant: 'yellow',
      });
    }

    actions.push({ id: 'adminNotes', label: 'Comentários', icon: 'sticky_note_2', variant: 'info' });

    if (this.canOpenPdf(book)) {
      actions.push({ id: 'openPdf', label: 'Ver PDF', icon: 'picture_as_pdf', variant: 'danger', appearance: 'stroked' });
    }

    if (this.canShowTrackAction(book)) {
      actions.push({ id: 'trackNumber', label: 'Rastreio', icon: 'local_shipping', variant: 'neutral' });
    }

    if (this.canChangeStatus(book)) {
      actions.push({ id: 'changeStatus', label: 'Mudar status', icon: 'sync_alt', variant: 'primary' });
    }

    actions.push({ id: 'showUsersInfo', label: 'Usuários', icon: 'group', variant: 'ghost', appearance: 'stroked' });

    if (this.canCancelDonation(book)) {
      actions.push({ id: 'cancelDonation', label: 'Cancelar', icon: 'delete_outline', variant: 'danger' });
    }

    return actions;
  }

  private getRequestCount(book: BookVMItem): number {
    return Math.max(book.totalInterested || 0, 0);
  }

  public getPrimaryActionLabel(book: BookVMItem): string {
    if (this.canChooseWinnerNow(book)) {
      return 'Escolher ganhador';
    }

    return 'Ver solicitações';
  }

  public getPrimaryActionIcon(book: BookVMItem): string {
    return this.canChooseWinnerNow(book) ? 'emoji_events' : 'format_list_bulleted';
  }

  public getDecisionNoticeLabel(book: BookVMItem): string {
    if (!this.shouldShowDecisionNotice(book) || !book.chooseDate) {
      return '';
    }

    const chooseDate = new Date(book.chooseDate);
    if (Number.isNaN(chooseDate.getTime())) {
      return '';
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dueDate = new Date(chooseDate.getFullYear(), chooseDate.getMonth(), chooseDate.getDate()).getTime();
    const dayDiff = Math.round((dueDate - today) / (24 * 60 * 60 * 1000));

    if (dayDiff > 0) {
      return `Decisão em ${dayDiff} ${dayDiff === 1 ? 'dia' : 'dias'}`;
    }

    if (dayDiff === 0) {
      return 'Decisão hoje';
    }

    const lateDays = Math.abs(dayDiff);
    return `Decisão atrasada há ${lateDays} ${lateDays === 1 ? 'dia' : 'dias'}`;
  }

  public canChooseWinnerNow(book: BookVMItem): boolean {
    if (book.status !== BookDonationStatus.WAITING_DECISION || !book.chooseDate) {
      return false;
    }

    const chooseDate = new Date(book.chooseDate);
    if (Number.isNaN(chooseDate.getTime())) {
      return false;
    }

    return Date.now() >= chooseDate.getTime();
  }

  public canShowPrimaryAction(book: BookVMItem): boolean {
    return !this.isEbook(book) && book.status !== BookDonationStatus.SCHEDULED;
  }

  public canShowDecisionDate(book: BookVMItem): boolean {
    return !this.isEbook(book) &&
      (book.status === BookDonationStatus.AVAILABLE || book.status === BookDonationStatus.WAITING_DECISION);
  }

  public canShowInterestedCount(book: BookVMItem): boolean {
    return !this.isEbook(book) && book.status !== BookDonationStatus.WAITING_APPROVAL;
  }

  public canShowReleaseInterest(book: BookVMItem): boolean {
    return book.status === BookDonationStatus.SCHEDULED ||
      (!this.isEbook(book) && book.status !== BookDonationStatus.WAITING_APPROVAL);
  }

  public canShowWinner(book: BookVMItem): boolean {
    return !this.isEbook(book) && !!book.winner;
  }

  public canShowTrackingInfo(book: BookVMItem): boolean {
    return !this.isEbook(book) &&
      (book.status === BookDonationStatus.WAITING_SEND ||
        book.status === BookDonationStatus.SENT ||
        book.status === BookDonationStatus.RECEIVED) &&
      !!book.trackingNumber;
  }

  public canShowTrackAction(book: BookVMItem): boolean {
    return !this.isEbook(book) &&
      (book.status === BookDonationStatus.WAITING_SEND || book.status === BookDonationStatus.SENT);
  }

  public canChangeStatus(book: BookVMItem): boolean {
    return this.getAllowedNewStatuses(book).length > 0;
  }

  private getAllowedNewStatuses(book: BookVMItem): BookDonationStatus[] {
    if (book.status === BookDonationStatus.WAITING_SEND) {
      return [BookDonationStatus.WAITING_DECISION];
    }
    if (book.status === BookDonationStatus.CANCELED && this.isEbook(book)) {
      return [BookDonationStatus.AVAILABLE];
    }
    return [];
  }

  public canRejectDonation(book: BookVMItem): boolean {
    return book.status === BookDonationStatus.WAITING_APPROVAL;
  }

  public canApproveDonation(book: BookVMItem): boolean {
    return book.status === BookDonationStatus.WAITING_APPROVAL;
  }

  public canCancelDonation(book: BookVMItem): boolean {
    return book.status !== BookDonationStatus.WAITING_APPROVAL &&
      book.status !== BookDonationStatus.CANCELED;
  }

  public openApproveDonationDialog(book: BookVMItem): void {
    const dialogRef = this.dialog.open(ApproveDonationDialogComponent, {
      width: 'min(92vw, 560px)',
      maxWidth: '92vw',
      autoFocus: true,
      panelClass: 'sharebook-mobile-dialog',
      data: {
        bookId: book.id,
        bookTitle: book.title,
        isEbook: this.isEbook(book)
      }
    });

    dialogRef.afterClosed()
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe((approved) => {
        if (!approved) {
          return;
        }

        this._toastr.success('Doação aprovada com sucesso.');
        this.reloadData();
      });
  }

  public openRejectDonationDialog(book: BookVMItem): void {
    const dialogRef = this.dialog.open(RejectDonationDialogComponent, {
      width: 'min(92vw, 560px)',
      maxWidth: '92vw',
      autoFocus: true,
      panelClass: 'sharebook-mobile-dialog',
      data: {
        bookId: book.id,
        bookTitle: book.title,
        isEbook: this.isEbook(book)
      }
    });

    dialogRef.afterClosed()
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe((rejected) => {
        if (!rejected) {
          return;
        }

        this._toastr.success('Doação reprovada e pessoa doadora notificada.');
        this.reloadData();
      });
  }

  public canOpenPdf(book: BookVMItem): boolean {
    return this.isEbook(book) && !!book.slug;
  }

  public getPdfUrl(book: BookVMItem): string {
    return `${this.config.apiEndpoint}/book/DownloadEBook/${book.slug}`;
  }

  public shouldShowDecisionNotice(book: BookVMItem): boolean {
    return !this.isEbook(book) &&
      (book.status === BookDonationStatus.AVAILABLE || book.status === BookDonationStatus.WAITING_DECISION);
  }

  private createEmptySummary(): AdminBookSummary {
    return {
      all: 0,
      needsAction: 0,
      shipping: 0,
      physical: 0,
      ebooks: 0,
      finished: 0,
      available: 0,
      scheduled: 0,
    };
  }
}
