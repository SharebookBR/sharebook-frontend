import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, Inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatTableDataSource } from '@angular/material/table';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { takeUntil, finalize, catchError } from 'rxjs/operators';
import { ToastrService } from 'ngx-toastr';
import { Router } from '@angular/router';

import { ConfirmationDialogComponent } from 'src/app/core/directives/confirmation-dialog/confirmation-dialog.component';
import { MyRequestItem } from 'src/app/features/book/MyRequestItem';
import { BookService } from 'src/app/features/book/services/book.service';
import { BookRequestStatus, getStatusDescription } from 'src/app/features/book/BookRequestStatus';
import { MyRequest } from 'src/app/features/book/MyRequest';
import { MyDownloadedEbook } from 'src/app/features/book/MyDownloadedEbook';
import { DonorModalComponent } from '../donor-modal/donor-modal.component';
import { SeoService } from 'src/app/core/services/seo/seo.service';
import { APP_CONFIG, AppConfig } from 'src/app/app-config.module';

type RequestsFilter = 'all' | 'awaiting' | 'won' | 'finished' | 'downloads';

@Component({
    selector: 'app-requesteds',
    templateUrl: './requesteds.component.html',
    styleUrls: ['./requesteds.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class RequestedsComponent implements OnInit, OnDestroy {
  public requestedBooks = new MatTableDataSource<MyRequestItem>();
  public allRequestedBooks: MyRequestItem[] = [];
  public selectedFilter: RequestsFilter = 'awaiting';
  public searchTerm = '';
  public ebooksDownloaded = 0;
  public downloadedEbooks: MyDownloadedEbook[] = [];
  public filteredDownloadedEbooks: MyDownloadedEbook[] = [];
  private _messageToModalBody: string;
  private _destroySubscribes$ = new Subject<void>();
  public isLoadingSubject = new BehaviorSubject<boolean>(false);
  public isLoading$ = this.isLoadingSubject.asObservable();

  constructor(
    private _bookService: BookService,
    private _toastr: ToastrService,
    private _router: Router,
    public dialog: MatDialog,
    private _seo: SeoService,
    @Inject(APP_CONFIG) private _config: AppConfig
  ) {}

  ngOnInit() {
    this._seo.generateTags({ title: 'Meus Pedidos' });
    this.buscarDados();
    this.loadEbookDownloadsSummary();
  }

  private loadEbookDownloadsSummary(): void {
    this._bookService
      .getMyEbookDownloadsSummary()
      .pipe(
        takeUntil(this._destroySubscribes$),
        catchError(() => of({ booksDownloaded: 0, items: [] }))
      )
      .subscribe(summary => {
        this.ebooksDownloaded = summary.booksDownloaded || 0;
        this.downloadedEbooks = summary.items || [];
        this.applyFilters();
      });
  }

  private buscarDados() {
    this.isLoadingSubject.next(true);
    this._bookService
      .getRequestedBooks(1, 9999)
      .pipe(
        takeUntil(this._destroySubscribes$),
        finalize(() => this.isLoadingSubject.next(false)),
        catchError(() => {
          this._toastr.error('Não foi possível carregar seus pedidos agora.');
          return of<MyRequest | null>(null);
        })
      )
      .subscribe((resp) => {
        if (!resp) {
          return;
        }
        this.allRequestedBooks = resp.items || [];
        this.applyFilters();
      });
  }

  public getTranslatedStatusDescription(status: string): string {
    return getStatusDescription(status);
  }

  public getStatusBadgeLabel(status: string): string {
    switch (status) {
      case BookRequestStatus.DONATED:
      case BookRequestStatus.DONATED_EXTRA:
        return 'Ganhou';
      case BookRequestStatus.AWAITING_ACTION:
        return 'Aguardando decisão';
      default:
        return this.getTranslatedStatusDescription(status);
    }
  }

  public isAwaitingDecision(status: string): boolean {
    return status === BookRequestStatus.AWAITING_ACTION;
  }

  public isChoiceDateOverdue(chooseDate: string | null | undefined): boolean {
    if (!chooseDate) {
      return false;
    }

    const expectedDate = chooseDate.slice(0, 10);
    const todayUtc = new Date().toISOString().slice(0, 10);
    return expectedDate < todayUtc;
  }

  public isDonated(status: string): boolean {
    return status === BookRequestStatus.DONATED || status === BookRequestStatus.DONATED_EXTRA;
  }

  public isExtraDonation(status: string): boolean {
    return status === BookRequestStatus.DONATED_EXTRA;
  }

  private isOriginalDonation(status: string): boolean {
    return status === BookRequestStatus.DONATED;
  }

  public getTrackingNumber(item: MyRequestItem): string | null {
    if (!this.isOriginalDonation(item.status)) {
      return null;
    }

    const trackingNumber = item.trackingNumber?.trim();
    return trackingNumber ? trackingNumber : null;
  }

  public getThumbnailUrl(item: Pick<MyRequestItem, 'imageSlug' | 'imageVersion'>): string | null {
    const imageSlug = item.imageSlug?.trim();
    if (!imageSlug) {
      return null;
    }

    const thumbnailName = imageSlug.replace(/\.[^.]+$/, '.webp');
    return this.getCoverUrl(`Thumbs/${thumbnailName}`, item.imageVersion);
  }

  public useOriginalCover(event: Event, item: Pick<MyRequestItem, 'imageSlug' | 'imageVersion'>): void {
    const image = event.target as HTMLImageElement;
    if (image.dataset.originalFallbackApplied === 'true' || !item.imageSlug?.trim()) {
      return;
    }

    image.dataset.originalFallbackApplied = 'true';
    image.src = this.getCoverUrl(item.imageSlug.trim(), item.imageVersion);
  }

  private getCoverUrl(fileName: string, imageVersion?: number): string {
    const imageBaseUrl = this._config.apiEndpoint.replace(/\/api\/?$/, '');
    const version = Number.isFinite(imageVersion) && (imageVersion ?? 0) > 0 ? `?v=${imageVersion}` : '';
    const encodedPath = fileName.split('/').map(segment => encodeURIComponent(segment)).join('/');
    return `${imageBaseUrl}/Images/Books/${encodedPath}${version}`;
  }

  public showLogistics(item: MyRequestItem): boolean {
    return this.isOriginalDonation(item.status);
  }

  public getLogisticsLabel(item: MyRequestItem): string {
    if (!this.isDonated(item.status)) {
      return 'Não se aplica';
    }

    switch ((item.bookStatus || '').toLowerCase()) {
      case 'waitingsend':
        return 'Aguardando envio';
      case 'sent':
        return 'Enviado';
      case 'received':
        return 'Recebido';
      default:
        return 'Em andamento';
    }
  }

  public getStatusBadgeBackgroundColor(status) {
    switch (status) {
      case BookRequestStatus.DONATED:
      case BookRequestStatus.DONATED_EXTRA:
        return '#28a745'; // success
      case BookRequestStatus.REFUSED:
        return '#f8bfd2'; // soft pink
      case BookRequestStatus.CANCELED:
        return '#dc3545'; // danger
      case BookRequestStatus.AWAITING_ACTION:
        return '#0a43a8'; // info
      default:
        return '#fff'; // light
    }
  }

  public getStatusBadgeTextColor(status) {
    switch (status) {
      case BookRequestStatus.DONATED:
      case BookRequestStatus.DONATED_EXTRA:
        return '#fff';
      case BookRequestStatus.REFUSED:
        return '#7a284b';
      case BookRequestStatus.CANCELED:
      case BookRequestStatus.AWAITING_ACTION:
        return '#fff';
      default:
        return '#414141';
    }
  }

  onCustomActionColum(iconClicked: string, param: MyRequestItem) {
    if (iconClicked === 'verDoador') {
      this.showDonor(param);
    } else {
      this.cancelRequest(param);
    }
  }

  private showDonor(param: MyRequestItem) {
    this._messageToModalBody = '';

    const modalRef = this.dialog.open(DonorModalComponent, {
      width: 'min(92vw, 560px)',
      maxWidth: '92vw',
      maxHeight: '90vh',
      autoFocus: false,
      panelClass: 'sharebook-mobile-dialog'
    });

    modalRef.componentInstance.bookId = param.bookId;
    modalRef.componentInstance.bookTitle = param.title;
    modalRef.componentInstance.messageBody = this._messageToModalBody;
  }

  private cancelRequest(param: MyRequestItem) {
    const confirmRef = this.dialog.open(ConfirmationDialogComponent, {
      minWidth: 450,
      data: {
        title: 'Cancelar solicitação',
        message: `Tem certeza que quer cancelar a solicitação do livro "${param.title}"?`,
        btnOkText: 'Sim, cancelar',
        btnCancelText: 'Não, manter solicitação',
      },
    });

    confirmRef.afterClosed().subscribe(confirmed => {
      if (!confirmed) return;

      this.isLoadingSubject.next(true);
      this._bookService
        .cancelRequest(param.requestId)
        .pipe(
          takeUntil(this._destroySubscribes$),
          finalize(() => {
            this.isLoadingSubject.next(false);
            this.buscarDados();
          }),
          catchError(() => {
            this._toastr.error('Não foi possível cancelar a solicitação agora.');
            return of(null);
          })
        )
        .subscribe();
    });
  }

  public doFilter = (value: string) => {
    this.searchTerm = (value || '').trim().toLocaleLowerCase();
    this.applyFilters();
  };

  public setFilter(filter: RequestsFilter): void {
    this.selectedFilter = filter;
    this.applyFilters();
  }

  public isClosedDonation(item: MyRequestItem): boolean {
    return this.isAwaitingDecision(item.status) &&
      ['waitingsend', 'sent', 'received', 'canceled'].includes((item.bookStatus || '').toLowerCase());
  }

  public canCancelRequest(item: MyRequestItem): boolean {
    return this.isAwaitingDecision(item.status) &&
      ['available', 'awaitingdonordecision'].includes((item.bookStatus || '').toLowerCase());
  }

  private isPendingRequest(item: MyRequestItem): boolean {
    return this.isAwaitingDecision(item.status) && !this.isClosedDonation(item);
  }

  private isFinishedRequest(item: MyRequestItem): boolean {
    return item.status === BookRequestStatus.REFUSED || item.status === BookRequestStatus.CANCELED ||
      this.isClosedDonation(item);
  }

  public canTalkToDonor(param: MyRequestItem): boolean {
    return this.isOriginalDonation(param.status);
  }

  public canMarkAsReceived(param: MyRequestItem): boolean {
    return this.isOriginalDonation(param.status) && (param.bookStatus || '').toLowerCase() !== 'received';
  }

  public contactAdministration(param: MyRequestItem): void {
    this._router.navigate(['/contact-us'], {
      queryParams: {
        message: `Ganhei "${param.title}" pela entrega especial e preciso de ajuda.`
      }
    });
  }

  public copyTrackingCode(param: MyRequestItem): void {
    const trackingNumber = this.getTrackingNumber(param);

    if (!trackingNumber || !navigator?.clipboard?.writeText) {
      this._toastr.info('Código de rastreio indisponível para cópia.');
      return;
    }

    navigator.clipboard.writeText(trackingNumber)
      .then(() => this._toastr.success('Código de rastreio copiado!'))
      .catch(() => this._toastr.error('Não foi possível copiar o código.'));
  }

  public confirmBookReceived(param: MyRequestItem): void {
    const confirmRef = this.dialog.open(ConfirmationDialogComponent, {
      minWidth: 450,
      data: {
        title: 'Confirmar recebimento',
        message: `Você confirma que recebeu o livro "${param.title}"?`,
        btnOkText: 'Sim, recebi',
        btnCancelText: 'Ainda não',
      },
    });

    confirmRef.afterClosed().subscribe(confirmed => {
      if (!confirmed) return;

      this.isLoadingSubject.next(true);
      this._bookService
        .markAsDelivered(param.bookId)
        .pipe(
          takeUntil(this._destroySubscribes$),
          finalize(() => this.isLoadingSubject.next(false))
        )
        .subscribe(
          () => {
            this._toastr.success('Recebimento confirmado com sucesso.');
            this.buscarDados();
          },
          () => this._toastr.error('Não foi possível confirmar o recebimento.')
        );
    });
  }

  public get waitingDecisionCount(): number {
    return this.allRequestedBooks.filter(x => this.isPendingRequest(x)).length;
  }

  public get wonCount(): number {
    return this.allRequestedBooks.filter(x => this.isDonated(x.status)).length;
  }

  public get finishedCount(): number {
    return this.allRequestedBooks.filter(x => this.isFinishedRequest(x)).length;
  }

  private applyFilters(): void {
    this.filteredDownloadedEbooks = this.downloadedEbooks.filter(ebook =>
      !this.searchTerm || `${ebook.title || ''} ${ebook.author || ''}`.toLocaleLowerCase().includes(this.searchTerm)
    );

    if (this.selectedFilter === 'downloads') {
      this.requestedBooks.data = [];
      return;
    }

    const filtered = this.allRequestedBooks.filter(request => {
      const matchesFilter = this.matchesFilter(request);
      const matchesSearch = !this.searchTerm ||
        `${request.title || ''} ${request.author || ''}`.toLocaleLowerCase().includes(this.searchTerm);

      return matchesFilter && matchesSearch;
    });

    this.requestedBooks.data = filtered;
  }

  private matchesFilter(request: MyRequestItem): boolean {
    switch (this.selectedFilter) {
      case 'awaiting':
        return this.isPendingRequest(request);
      case 'won':
        return this.isDonated(request.status);
      case 'finished':
        return this.isFinishedRequest(request);
      default:
        return true;
    }
  }

  ngOnDestroy() {
    this._destroySubscribes$.next();
    this._destroySubscribes$.complete();
  }
}
