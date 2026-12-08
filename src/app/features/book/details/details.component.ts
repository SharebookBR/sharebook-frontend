import { Component, Inject, OnInit, OnDestroy, Optional, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { RESPONSE } from 'src/express.tokens';
import { respondBookNotLoaded } from 'src/app/core/ssr/ssr-degraded';
import { Response } from 'express';
import { Subject, of, timer, zip } from 'rxjs';
import { takeUntil, catchError } from 'rxjs/operators';

import { BookService } from 'src/app/features/book/services/book.service';
import { Category } from 'src/app/features/category/category';
import { FreightOptions } from 'src/app/features/book/freightOptions';
import { UserService } from 'src/app/core/services/user/user.service';
import { Book } from 'src/app/features/book/book';
import { CategoryService } from 'src/app/features/category/services/category.service';

import { MatDialog } from '@angular/material/dialog';
import { RequestComponent } from '../request/request.component';
import { AuthenticationService } from 'src/app/core/services/authentication/authentication.service';
import { UserInfo } from 'src/app/core/models/userInfo';
import { APP_CONFIG, AppConfig } from 'src/app/app-config.module';
import { SeoService } from 'src/app/core/services/seo/seo.service';
import { BookDonationStatus } from 'src/app/features/book/BookDonationStatus';
import { ConfirmationDialogComponent } from 'src/app/core/directives/confirmation-dialog/confirmation-dialog.component';
import { ToastrService } from 'ngx-toastr';
import { PlatformService } from 'src/app/core/services/platform/platform.service';
import { GoogleAnalyticsService } from 'src/app/core/services/analytics/google-analytics.service';
import { buildBookMetaDescription } from 'src/app/core/services/seo/book-meta-description';
import { BookCardInput } from 'src/app/shared/book-card/book-card.component';
import { EbookDownloadUrlService } from 'src/app/features/book/services/ebook-download-url.service';
import { ReleaseInterestStatus } from 'src/app/features/book/releaseInterestStatus';
import { daysUntilRelease, formatReleaseDateLong } from 'src/app/core/utils/release-date';
import { UntypedFormControl, Validators } from '@angular/forms';

@Component({
    selector: 'app-details',
    templateUrl: './details.component.html',
    styleUrls: ['./details.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class DetailsComponent implements OnInit, OnDestroy {
  freightOptions: FreightOptions[] = [];
  categories: Category[] = [];

  userProfile: string;
  isAdminLogged = false;
  pageTitle: string;
  state = 'loading';
  authenticated: Boolean = false;
  requested: Boolean = false;
  available: Boolean = false;
  upcoming: Boolean = false;
  releaseInterest: ReleaseInterestStatus = { total: 0, subscribed: false };
  releaseInterestBusy = false;
  justNotified = false;
  copyrightReportMode = false;
  copyrightRecaptcha = new UntypedFormControl(null, Validators.required);

  myUser: UserInfo = new UserInfo();
  bookInfo: Book = new Book();
  recommendations: Book[] = [];
  categoryName: string;
  freightName: string;
  isFreeFreight: Boolean = true;
  daysToChoose: number;
  chooseDateInfo: string;
  isCheckedFreight: boolean;

  private _destroySubscribes$ = new Subject<void>();

  constructor(
    private _scBook: BookService,
    private _scUser: UserService,
    private _activatedRoute: ActivatedRoute,
    private _router: Router,
    public dialog: MatDialog,
    private _scAuthentication: AuthenticationService,
    private _scCategory: CategoryService,
    private _seo: SeoService,
    private _toastr: ToastrService,
    private _platform: PlatformService,
    private _ga: GoogleAnalyticsService,
    private _ebookDownloadUrl: EbookDownloadUrlService,
    @Inject(APP_CONFIG) private config: AppConfig,
    @Optional() @Inject(RESPONSE) private response: Response,
    private _cdr: ChangeDetectorRef
  ) {
    this._scAuthentication.checkTokenValidity();
  }

  ngOnInit() {
    this.state = 'loading';
    if (this._scUser.getLoggedUserFromLocalStorage()) {
      this.userProfile = this._scUser.getLoggedUserFromLocalStorage().profile;
      this.isAdminLogged = this.userProfile === 'Administrator';
      this.getMyUser();
    } else {
      this.getBook();
    }
  }

  getMyUser() {
    this._scUser
      .getUserData()
      .pipe(
        takeUntil(this._destroySubscribes$),
        catchError(() => of(null))
      )
      .subscribe((x) => {
        this.myUser = x || new UserInfo();
        this.getBook();
      });
  }

  getBook() {
    let slug = '';
    this._activatedRoute.params
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe((param) => (slug = param.slug));

    if (slug) {
      this._scBook
        .getBySlug(slug)
        .pipe(takeUntil(this._destroySubscribes$))
        .subscribe(
          (book) => {
            this._scBook
              .getFreightOptions()
              .pipe(
                takeUntil(this._destroySubscribes$),
                catchError(() => of([]))
              )
              .subscribe((data) => {
                this.freightOptions = data;

                this.freightName = book.freightOption;

                this.bookInfo = book;
                this.loadRecommendations(book.id);
                this.pageTitle = this.bookInfo.title;
                this.available =
                  this.bookInfo.status === BookDonationStatus.AVAILABLE;
                this.upcoming =
                  this.bookInfo.status === BookDonationStatus.SCHEDULED;
                if (this.upcoming) {
                  this.loadReleaseInterest(book.id);
                }

                const chooseDate = Math.floor(
                  new Date(this.bookInfo.chooseDate).getTime() /
                  (3600 * 24 * 1000)
                );
                const todayDate = Math.floor(
                  new Date().getTime() / (3600 * 24 * 1000)
                );

                this.daysToChoose = chooseDate - todayDate;
                const daysLeftMessage = (this.daysToChoose && this.daysToChoose > 1)
                  ? 'Daqui a ' + this.daysToChoose + ' dias'
                  : 'Daqui a 1 dia';
                const isToday = (!this.daysToChoose || this.daysToChoose <= 0);
                this.chooseDateInfo = isToday ? 'Hoje' : daysLeftMessage;


                if (this.myUser.name) {
                  switch (book.freightOption) {
                    case 'City': {
                      if (book.city !== this.myUser.address.city) {
                        this.isFreeFreight = false;
                      }
                      break;
                    }
                    case 'State': {
                      if (book.state !== this.myUser.address.state) {
                        this.isFreeFreight = false;
                      }
                      break;
                    }
                    case 'WithoutFreight': {
                      this.isFreeFreight = false;
                      break;
                    }
                    default: {
                      this.isFreeFreight = true;
                    }
                  }
                }

                if (this.userProfile && book.id) {
                  this._scBook
                    .getRequested(book.id)
                    .pipe(
                      takeUntil(this._destroySubscribes$),
                      catchError(() => of(null))
                    )
                    .subscribe((requested) => {
                      this.requested = requested?.value?.bookRequested;
                      this.state = 'ready';
                      this._cdr.markForCheck();
                    });
                } else {
                  this.state = 'ready';
                  this._cdr.markForCheck();
                }

                const metaDescription = buildBookMetaDescription({
                  title: this.bookInfo.title,
                  author: this.bookInfo.author,
                  type: this.bookInfo.type,
                  synopsis: this.bookInfo.synopsis,
                });

                this._seo.generateTags({
                  title: this.bookInfo.title,
                  description: metaDescription,
                  image: this.bookInfo.imageUrl,
                  slug: slug,
                });

                this._seo.addStructuredData({
                  '@context': 'https://schema.org',
                  '@type': 'Book',
                  name: this.bookInfo.title,
                  author: this.bookInfo.author,
                  description: this.bookInfo.synopsis,
                  image: this.bookInfo.imageUrl,
                  publisher: {
                    '@type': 'Organization',
                    name: 'ShareBook'
                  }
                });
              });
          },
          (err) => {
            console.error(err);
            // 404 só se o livro de fato não existe; se a API falhou na renderização, 503.
            respondBookNotLoaded(this.response);
            this.pageTitle = 'Ops... Não encontramos essa página :/';
            this.state = 'not-found';
            this._cdr.markForCheck();
          }
        );
    } else {
      this.response?.status(404);
      this.pageTitle = 'Ops... Não encontramos essa página :/';
      this.state = 'not-found';
    }
  }

  /** Só para pessoa logada: descobre se já pediu o aviso. Visitante não faz chamada nenhuma. */
  private loadReleaseInterest(bookId: string): void {
    if (!this.userProfile) {
      return;
    }

    this._scBook
      .getReleaseInterest(bookId)
      .pipe(
        takeUntil(this._destroySubscribes$),
        catchError(() => of(null))
      )
      .subscribe((status) => {
        if (!status) {
          return;
        }
        this.releaseInterest = status;
        this._cdr.markForCheck();

        // Voltou do login clicando em "Quero ser avisado": conclui o pedido sozinho.
        if (this._activatedRoute.snapshot.queryParamMap.get('avisar') === '1') {
          this._router.navigate([], { queryParams: { avisar: null }, queryParamsHandling: 'merge', replaceUrl: true });
          if (!status.subscribed) {
            this.subscribeToRelease();
          }
        }
      });
  }

  onWantToBeNotified(): void {
    this._ga.sendEvent('release_interest_click', {
      book_title: this.bookInfo.title,
      book_slug: this.bookInfo.slug,
      auth_state: this.userProfile ? 'logged_in' : 'logged_out'
    });

    if (!this.userProfile) {
      // Mesmo botão para todo mundo: quem não está logada entra e volta aqui, e o pedido é concluído ao voltar.
      this._router.navigate(['/login'], {
        queryParams: { returnUrl: `/livros/${this.bookInfo.slug}?avisar=1` },
      });
      return;
    }
    this.subscribeToRelease();
  }

  private subscribeToRelease(): void {
    if (this.releaseInterestBusy) {
      return;
    }
    this.releaseInterestBusy = true;
    this._cdr.markForCheck();

    // O tempo mínimo faz a animação do sino ser percebida mesmo quando a API responde na hora.
    zip(this._scBook.subscribeReleaseInterest(this.bookInfo.id), timer(600))
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe(
        ([status]) => {
          this.releaseInterest = status;
          this.releaseInterestBusy = false;
          this.justNotified = true;
          this._toastr.success(
            `Combinado! Avisaremos por e-mail em ${this.releaseDateLong}. Nesse dia, ${this.isEbook() ? 'o livro digital estará disponível para você baixar.' : 'lembre-se de solicitar o livro.'}`
          );
          this._ga.sendEvent('release_interest_subscribe', { book_title: this.bookInfo.title, book_slug: this.bookInfo.slug });
          this._cdr.markForCheck();
        },
        (error) => {
          this.releaseInterestBusy = false;
          // O errorInterceptor já entrega as mensagens da API como array de textos.
          const message = Array.isArray(error) && error.length
            ? error.join(' ')
            : 'Não foi possível pedir o aviso agora. Tente novamente.';
          this._toastr.error(message);
          this._cdr.markForCheck();
        }
      );
  }

  onRequestBook() {
    const modalRef = this.dialog.open(RequestComponent, {
      width: 'min(92vw, 560px)',
      maxWidth: '92vw',
      maxHeight: '90vh',
      autoFocus: false,
      panelClass: 'sharebook-mobile-dialog'
    });

    modalRef.afterClosed().subscribe(result => {
      if (result) {
        this.requested = true;
        this._cdr.markForCheck();
      }
    });

    modalRef.componentInstance.bookId = this.bookInfo.id;
    modalRef.componentInstance.bookTitle = this.bookInfo.title;
    modalRef.componentInstance.bookSlug = this.bookInfo.slug;
  }

  onLoginBook() {
    this._router.navigate(['/login'], {
      queryParams: { returnUrl: this._activatedRoute.snapshot.url.join('/') },
    });
  }

  onConvertImageToBase64(event: any) {
    if (event.target.files && event.target.files[0]) {
      const reader = new FileReader();
      reader.readAsDataURL(event.target.files[0]);

      reader.onload = (event) => {
        if (!event.target) {
          return;
        }
        const img = (<string>event.target['result']).split(',');
        this.bookInfo.imageBytes = img[1];
        this._cdr.markForCheck();
      };
    }
  }

  onReportCopyright() {
    if (!this.copyrightRecaptcha.valid) {
      this._toastr.error('Confirme o reCAPTCHA antes de denunciar.');
      return;
    }

    const confirmRef = this.dialog.open(ConfirmationDialogComponent, {
      width: 'min(92vw, 560px)',
      maxWidth: '92vw',
      maxHeight: '90vh',
      autoFocus: false,
      panelClass: 'sharebook-mobile-dialog',
      data: {
        title: 'Reportar direitos autorais',
        message: 'Confirma a denúncia de violação de direitos autorais neste livro digital? Nossa equipe será notificada para revisão.',
        btnOkText: 'Confirmar denúncia',
        btnCancelText: 'Cancelar'
      }
    });

    confirmRef.afterClosed()
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe(confirmed => {
        if (!confirmed) return;

        this._scBook.reportCopyright(this.bookInfo.slug, this.copyrightRecaptcha.value)
          .pipe(takeUntil(this._destroySubscribes$))
          .subscribe(
            () => {
              this._toastr.success('Denúncia enviada. Obrigado pela colaboração.');
              this.copyrightReportMode = false;
              this.copyrightRecaptcha.setValue(null);
              this._cdr.markForCheck();
            },
            (error) => {
              console.error('Erro ao reportar direitos autorais:', error);
              const errorMessage = error?.error?.messages?.join(' ') || error?.message || 'Erro ao enviar denúncia.';
              this._toastr.error(errorMessage);
              this.copyrightRecaptcha.setValue(null);
              this._cdr.markForCheck();
            }
          );
      });
  }

  startCopyrightReport() {
    this.copyrightReportMode = true;
    this._cdr.markForCheck();
  }

  cancelCopyrightReport() {
    this.copyrightReportMode = false;
    this.copyrightRecaptcha.setValue(null);
    this._cdr.markForCheck();
  }

  ngOnDestroy() {
    this._destroySubscribes$.next();
    this._destroySubscribes$.complete();
  }

  /** Dias até a abertura (0 = hoje). Nulo se a data estiver ausente ou inválida. */
  get releaseDays(): number | null {
    return daysUntilRelease(this.bookInfo?.releaseDate);
  }

  get releaseDateLong(): string {
    return formatReleaseDateLong(this.bookInfo?.releaseDate);
  }

  isEbook(): boolean {
    return this.bookInfo.type === 'Eletronic';
  }

  getBookTypeLabel(): string {
    return this.isEbook() ? 'Livro digital' : 'Livro físico';
  }

  getAuthorSearchLink(author?: string): string[] {
    return ['/buscar', (author || this.bookInfo.author || '').trim()];
  }

  getAuthorList(): string[] {
    const rawAuthor = (this.bookInfo?.author || '').trim();
    if (!rawAuthor) {
      return [];
    }

    return rawAuthor
      .split(/\s*(?:,|;|\s+e\s+|\s+&\s+|\s+and\s+)\s*/i)
      .map(author => author.trim())
      .filter(Boolean);
  }

  getCategoryLink(): string[] | null {
    const categoryInfo = this.bookInfo?.categoryInfo;
    const categoryName = this.getCategoryName();

    if (!categoryName) {
      return null;
    }

    if (categoryInfo?.parentCategoryName) {
      return [
        '/categorias',
        this._scCategory.generateSlug(categoryInfo.parentCategoryName),
        this._scCategory.generateSlug(categoryInfo.name),
      ];
    }
    return ['/categorias', this._scCategory.generateSlug(categoryName)];
  }

  getCategoryName(): string {
    if (this.bookInfo?.categoryInfo?.name) {
      return this.bookInfo.categoryInfo.name;
    }
    if (!this.bookInfo?.category) {
      return '';
    }

    return typeof this.bookInfo.category === 'string'
      ? this.bookInfo.category
      : this.bookInfo.category.name || '';
  }

  getTagLink(tagId: string): string[] {
    return ['/tags', tagId];
  }

  getParentCategoryLink(): string[] | null {
    const categoryInfo = this.bookInfo?.categoryInfo;
    if (!categoryInfo?.parentCategoryName) {
      return null;
    }

    return ['/categorias', this._scCategory.generateSlug(categoryInfo.parentCategoryName)];
  }

  getParentCategoryName(): string {
    return this.bookInfo?.categoryInfo?.parentCategoryName || '';
  }
  async onDownloadEbook() {
    const slug = this.bookInfo.slug;
    if (!slug) {
      return;
    }

    const pendingWindow = this._platform.open('about:blank', '_blank');
    this._ga.sendEvent('ebook_download', {
      book_title: this.bookInfo.title,
      book_slug: slug,
    });

    try {
      const downloadUrl = await this._ebookDownloadUrl.getDownloadUrl(slug);
      this._platform.navigateOpenedWindow(pendingWindow, downloadUrl);
    } catch {
      this._platform.navigateOpenedWindow(pendingWindow, `${this.config.apiEndpoint}/book/DownloadEBook/${slug}`);
    }
  }

  getEbookSocialProofLabel(): string {
    const totalReceived = this.bookInfo?.downloadCount || 0;

    if (totalReceived <= 0) {
      return 'Seja o primeiro a receber este livro';
    }

    if (totalReceived === 1) {
      return '1 pessoa já recebeu este livro';
    }

    return `${totalReceived} pessoas já receberam este livro`;
  }

  showShareModal = false;

  onShareWithFriends(): void {
    this._ga.sendEvent('share_modal_open', {
      book_title: this.bookInfo.title,
      book_slug: this.bookInfo.slug,
    });
    this.showShareModal = true;
  }

  closeShareModal(): void {
    this.showShareModal = false;
  }

  shareTo(channel: 'linkedin' | 'whatsapp' | 'facebook'): void {
    const shareUrl = `https://www.sharebook.com.br/livros/${this.bookInfo?.slug || ''}`;
    const title = this.bookInfo?.title || 'Livro no ShareBook';

    this._ga.sendEvent('social_share', {
      book_title: title,
      book_slug: this.bookInfo?.slug,
      method: channel,
    });

    const viralText = `Encontrei este livro grátis no ShareBook 📚 ${title}. Bora ler também?`;
    const shareTextWithLink = `${viralText} ${shareUrl}`;

    let targetUrl = '';
    if (channel === 'linkedin') {
      targetUrl = `https://www.linkedin.com/shareArticle?mini=true&url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(title)}&summary=${encodeURIComponent(viralText)}`;
    }

    if (channel === 'whatsapp') {
      targetUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareTextWithLink)}`;
    }

    if (channel === 'facebook') {
      targetUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
      this.copyShareText(shareTextWithLink)
        .then(() => this._toastr.success('Texto copiado! Cole no post do Facebook.'))
        .catch(() => this._toastr.info('Copie o texto manualmente após abrir o Facebook.'));
    }

    if (targetUrl) {
      this._platform.open(targetUrl, '_blank');
      this.closeShareModal();
      return;
    }

    this._toastr.info('Não foi possível abrir o compartilhamento.');
  }

  getAmazonLink(): string {
    const query = encodeURIComponent(`${this.bookInfo.title || ''} ${this.bookInfo.author || ''}`.trim());
    return `https://www.amazon.com.br/s?k=${query}&tag=sharebook09-20`;
  }

  onAmazonClick(): void {
    this._ga.sendEvent('amazon_click', {
      book_title: this.bookInfo.title,
      book_slug: this.bookInfo.slug,
    });
  }

  onRecommendationClick(book: BookCardInput, position: number): void {
    this._ga.sendEvent('recommendation_click', {
      source_book_slug: this.bookInfo.slug,
      recommended_book_slug: book.slug,
      recommended_book_type: book.type,
      position,
    });
  }

  private loadRecommendations(bookId: string): void {
    this._scBook
      .getRecommendations(bookId, 6)
      .pipe(takeUntil(this._destroySubscribes$))
      .subscribe(
        books => {
          this.recommendations = books;
          if (books.length > 0) {
            this._ga.sendEvent('recommendation_impression', {
              source_book_slug: this.bookInfo.slug,
              first_recommended_book_slug: books[0].slug,
              recommendation_count: books.length,
            });
          }
          this._cdr.markForCheck();
        },
        error => {
          console.error('Erro ao carregar recomendações:', error);
          this.recommendations = [];
          this._cdr.markForCheck();
        }
      );
  }

  private copyShareText(text: string): Promise<void> {
    return this._platform.writeClipboardText(text);
  }
}
