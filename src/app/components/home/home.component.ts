import { Component, OnInit, OnDestroy, ChangeDetectorRef, ChangeDetectionStrategy, Inject, PLATFORM_ID, makeStateKey, TransferState } from '@angular/core';
import { isPlatformBrowser, isPlatformServer } from '@angular/common';
import { Subject, of } from 'rxjs';
import { takeUntil, catchError, switchMap } from 'rxjs/operators';

import { BookService } from 'src/app/features/book/services/book.service';
import { Book } from 'src/app/features/book/book';
import { SeoService } from 'src/app/core/services/seo/seo.service';
import { CategoryService } from 'src/app/features/category/services/category.service';
import { CategoryShowcase, ShowcaseBookItem } from '../../core/models/home-showcase';
import { TagBooksPage, TagService } from 'src/app/features/tag/services/tag.service';
import { GoogleAnalyticsService } from 'src/app/core/services/analytics/google-analytics.service';
import { BookShelfSelection } from 'src/app/shared/book-shelf/book-shelf.component';

const EDITORIAL_SHOWCASE_RANDOM_SEED_KEY = makeStateKey<number>('home:editorial-showcase-random-seed');

const HUNGER_GAMES_SERIES_ORDER = [
  'Jogos Vorazes',
  'Em Chamas',
  'A Esperança',
  'A Cantiga dos Pássaros e das Serpentes',
  'Amanhecer na Colheita'
];

const PRIORITY_PHYSICAL_BOOK_SLUGS = [
  'bill-gates-x-bill-gates-o-pensamento-do-maior',
  'a-paciente-silenciosa',
  'a-menina-que-roubava-livros_copy1',
  'harry-potter-e-a-pedra-filosofal_copy4',
  'e-assim-que-acaba_copy1',
  'o-hobbit'
];

const PRIORITY_DANGEROUS_LOVE_BOOK_SLUGS = [
  'dom-casmurro_copy2',
  'o-fantasma-da-opera',
  'carmilla'
];

const PRIORITY_WITCHES_BOOK_SLUGS = [
  'bruxa-por-acaso-o-gala-de-milhoes'
];

type HomeShelfId =
  | 'physical'
  | 'hunger_games'
  | 'witches'
  | 'children'
  | 'dangerous_love'
  | 'top_downloads_30d'
  | 'new_digital'
  | 'weekly_surprise';

@Component({
    selector: 'app-home',
    templateUrl: './home.component.html',
    styleUrls: ['./home.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: false
})
export class HomeComponent implements OnInit, OnDestroy {
  public availableBooks: ShowcaseBookItem[] = [];
  public hasBook: Boolean = true;
  public ebooks: Book[] = [];
  public recentEbooksCount: number = 0;
  public weeklySurprise: CategoryShowcase | null = null;
  public topDownloadedEbooks: ShowcaseBookItem[] = [];

  public witchesShowcase: Book[] = [];

  public childrenShowcase: Book[] = [];

  public dangerousLoveShowcase: Book[] = [];

  public hungerGamesShowcase: Book[] = [];

  private _destroySubscribes$ = new Subject<void>();
  private readonly _editorialShowcaseRandomSeed: number;
  private _witchesPool: Book[] = [];
  private _childrenPool: Book[] = [];
  private _dangerousLovePool: Book[] = [];
  private _browserShuffleTimeouts: ReturnType<typeof setTimeout>[] = [];
  private readonly _campaignViewSessionKey = 'sharebook:analytics:vakinha-celebration-banner-view';
  private readonly _campaignAnalyticsParams = {
    placement: 'home_hero',
    campaign: 'vaquinha_um_livro_virou_treze',
    variant: 'celebration_violet_gold'
  };

  constructor(
    private _scBook: BookService,
    private _seo: SeoService,
    private _categoryService: CategoryService,
    private _tagService: TagService,
    private _cdr: ChangeDetectorRef,
    private _transferState: TransferState,
    private _analytics: GoogleAnalyticsService,
    @Inject(PLATFORM_ID) private _platformId: Object
  ) {
    this._editorialShowcaseRandomSeed = this.getEditorialShowcaseRandomSeed();
  }

  ngOnInit() {
    this._seo.generateTags({
      title: 'Livros grátis, digitais e físicos',
      description:
        'Encontre livros gratuitos para ler e compartilhar. Explore livros digitais e encontre livros físicos disponíveis para doação no Sharebook.'
    });
    this._seo.addStructuredData({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': 'https://www.sharebook.com.br/#organization',
          name: 'ShareBook',
          url: 'https://www.sharebook.com.br/'
        },
        {
          '@type': 'WebSite',
          '@id': 'https://www.sharebook.com.br/#website',
          url: 'https://www.sharebook.com.br/',
          name: 'ShareBook',
          publisher: {
            '@id': 'https://www.sharebook.com.br/#organization'
          },
          potentialAction: {
            '@type': 'SearchAction',
            target: 'https://www.sharebook.com.br/buscar/{search_term_string}',
            'query-input': 'required name=search_term_string'
          }
        }
      ]
    });
    this.getBooks();
    this.getEbooks();
    this.getWitchesShowcase();
    this.getChildrenShowcase();
    this.getDangerousLoveShowcase();
    this.getHungerGamesShowcase();
    this.getTopDownloadedEbooks();
    this.getWeeklySurprise();
    this.trackCampaignBannerView();
  }

  public trackCampaignCtaClick(): void {
    this._analytics.sendEvent('vakinha_cta_click', this._campaignAnalyticsParams);
  }

  public onShelfBookImpression(shelfId: HomeShelfId, selection: BookShelfSelection): void {
    this._analytics.sendEvent(this.getShelfPositionEventName(shelfId, selection.position, 'impression'), {
      book_title: selection.book.title,
      book_slug: selection.book.slug,
      shelf_id: shelfId,
      position: selection.position,
    });
  }

  public onShelfBookClick(shelfId: HomeShelfId, selection: BookShelfSelection): void {
    this._analytics.sendEvent(this.getShelfPositionEventName(shelfId, selection.position, 'click'), {
      book_title: selection.book.title,
      book_slug: selection.book.slug,
      shelf_id: shelfId,
      position: selection.position,
    });
  }

  private trackCampaignBannerView(): void {
    if (!isPlatformBrowser(this._platformId) || sessionStorage.getItem(this._campaignViewSessionKey)) {
      return;
    }

    this._analytics.sendEvent('vakinha_banner_view', this._campaignAnalyticsParams);
    sessionStorage.setItem(this._campaignViewSessionKey, '1');
  }

  getWitchesShowcase() {
    this._categoryService
      .getByHierarchySlugs('ficcao', 'bruxas-magia')
      .pipe(
        switchMap((category) =>
          category
            ? this._scBook.getBooksByCategoryId(category.id, 1, 30)
            : of({ items: [] })
        ),
        catchError(() => of({ items: [] })),
        takeUntil(this._destroySubscribes$)
      )
      .subscribe((response) => {
        this._witchesPool = response.items ?? [];
        this.witchesShowcase = this.selectShowcaseBooksWithPriorities(
          this._witchesPool,
          this._editorialShowcaseRandomSeed + 1,
          PRIORITY_WITCHES_BOOK_SLUGS
        );
        this.shuffleShowcaseInBrowser('witches');
        this._cdr.markForCheck();
      });
  }

  getDangerousLoveShowcase() {
    this._tagService
      .getBooksByTag('amores-perigosos', 1, 100)
      .pipe(
        catchError(() => of({ page: 1, itemsPerPage: 100, totalItems: 0, items: [] } as TagBooksPage)),
        takeUntil(this._destroySubscribes$)
      )
      .subscribe((response) => {
        this._dangerousLovePool = response.items ?? [];
        this.dangerousLoveShowcase = this.selectShowcaseBooksWithPriorities(
          this._dangerousLovePool,
          this._editorialShowcaseRandomSeed + 2,
          PRIORITY_DANGEROUS_LOVE_BOOK_SLUGS
        );
        this.shuffleShowcaseInBrowser('dangerousLove');
        this._cdr.markForCheck();
      });
  }

  getChildrenShowcase() {
    this._categoryService
      .getBySlug('infantil-juvenil')
      .pipe(
        switchMap((category) =>
          category
            ? this._scBook.getBooksByCategoryTreeId(category.id, 1, 100)
            : of({ items: [] })
        ),
        catchError(() => of({ items: [] })),
        takeUntil(this._destroySubscribes$)
      )
      .subscribe((response) => {
        this._childrenPool = (response.items ?? []).filter((book: Book) => book.type === 'Eletronic');
        this.childrenShowcase = this.selectShowcaseBooks(
          this._childrenPool,
          this._editorialShowcaseRandomSeed + 3
        );
        this.shuffleShowcaseInBrowser('children');
        this._cdr.markForCheck();
      });
  }

  getHungerGamesShowcase() {
    this._tagService
      .getBooksByTag('jogos-vorazes', 1, HUNGER_GAMES_SERIES_ORDER.length)
      .pipe(
        catchError(() => of({ page: 1, itemsPerPage: HUNGER_GAMES_SERIES_ORDER.length, totalItems: 0, items: [] } as TagBooksPage)),
        takeUntil(this._destroySubscribes$)
      )
      .subscribe((response) => {
        this.hungerGamesShowcase = [...(response.items ?? [])].sort(
          (left, right) => this.getHungerGamesSeriesPosition(left) - this.getHungerGamesSeriesPosition(right)
        );
        this._cdr.markForCheck();
      });
  }

  private getHungerGamesSeriesPosition(book: Book): number {
    const position = HUNGER_GAMES_SERIES_ORDER.indexOf(book.title);
    return position === -1 ? HUNGER_GAMES_SERIES_ORDER.length : position;
  }

  private getEditorialShowcaseRandomSeed(): number {
    const storedSeed = this._transferState.get(EDITORIAL_SHOWCASE_RANDOM_SEED_KEY, null);

    if (storedSeed !== null) {
      return storedSeed;
    }

    const seed = Math.floor(Math.random() * 2147483647);

    if (isPlatformServer(this._platformId)) {
      this._transferState.set(EDITORIAL_SHOWCASE_RANDOM_SEED_KEY, seed);
    }

    return seed;
  }

  private shuffleShowcaseInBrowser(showcase: 'witches' | 'children' | 'dangerousLove') {
    if (!isPlatformBrowser(this._platformId)) {
      return;
    }

    const timeout = setTimeout(() => {
      const seed = this.createBrowserRandomSeed();

      if (showcase === 'witches' && this._witchesPool.length > 1) {
        this.witchesShowcase = this.selectShowcaseBooksWithPriorities(
          this._witchesPool,
          seed + 1,
          PRIORITY_WITCHES_BOOK_SLUGS
        );
      }

      if (showcase === 'children' && this._childrenPool.length > 1) {
        this.childrenShowcase = this.selectShowcaseBooks(this._childrenPool, seed + 3);
      }

      if (showcase === 'dangerousLove' && this._dangerousLovePool.length > 1) {
        this.dangerousLoveShowcase = this.selectShowcaseBooksWithPriorities(
          this._dangerousLovePool,
          seed + 2,
          PRIORITY_DANGEROUS_LOVE_BOOK_SLUGS
        );
      }

      this._cdr.markForCheck();
    });

    this._browserShuffleTimeouts.push(timeout);
  }

  private createBrowserRandomSeed(): number {
    return Math.floor(Math.random() * 2147483647);
  }

  private shuffleBooks<T>(books: T[], seed: number): T[] {
    const shuffled = [...books];
    const random = this.createSeededRandom(seed);

    for (let index = shuffled.length - 1; index > 0; index--) {
      const randomIndex = Math.floor(random() * (index + 1));
      [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
    }

    return shuffled;
  }

  private selectShowcaseBooks<T>(books: T[], seed: number): T[] {
    return this.shuffleBooks(books, seed).slice(0, 12);
  }

  private selectShowcaseBooksWithPriorities(
    books: Book[],
    seed: number,
    prioritySlugs: readonly string[]
  ): Book[] {
    const priorityBySlug = new Map(prioritySlugs.map((slug, index) => [slug, index]));
    const priorityBooks = books
      .filter(book => priorityBySlug.has(book.slug))
      .sort((left, right) => priorityBySlug.get(left.slug)! - priorityBySlug.get(right.slug)!);
    const remainingBooks = books.filter(book => !priorityBySlug.has(book.slug));

    return [...priorityBooks, ...this.shuffleBooks(remainingBooks, seed)].slice(0, 12);
  }

  private getShelfPositionEventName(
    shelfId: HomeShelfId,
    position: number,
    interaction: 'impression' | 'click'
  ): string {
    return `shelf_${shelfId}_p${position}_${interaction}`;
  }

  private createSeededRandom(seed: number): () => number {
    let state = seed % 2147483647;

    if (state <= 0) {
      state += 2147483646;
    }

    return () => {
      state = (state * 16807) % 2147483647;
      return (state - 1) / 2147483646;
    };
  }

  getBooks() {
    this._scBook
      .getFeaturedPrintedBooks()
      .pipe(takeUntil(this._destroySubscribes$), catchError(() => of([] as Book[])))
      .subscribe((books) => {
        this.availableBooks = this.orderFeaturedPrintedBooks(books);
        this.hasBook = this.availableBooks.length > 0;
        this._cdr.markForCheck();
      });
  }

  getWeeklySurprise() {
    this._scBook
      .getWeeklySurpriseCategory()
      .pipe(takeUntil(this._destroySubscribes$), catchError(() => of(null)))
      .subscribe((showcase) => {
        this.weeklySurprise = showcase;
        this._cdr.markForCheck();
      });
  }

  getTopDownloadedEbooks() {
    this._scBook
      .getTopDownloadedEbooks(30)
      .pipe(takeUntil(this._destroySubscribes$), catchError(() => of([] as ShowcaseBookItem[])))
      .subscribe((books) => {
        this.topDownloadedEbooks = books;
        this._cdr.markForCheck();
      });

  }

  getWeeklySurpriseLink(): string[] {
    if (!this.weeklySurprise) {
      return ['/categorias'];
    }

    const categorySlug = this._categoryService.generateSlug(this.weeklySurprise.name);
    return this.weeklySurprise.parentName
      ? ['/categorias', this._categoryService.generateSlug(this.weeklySurprise.parentName), categorySlug]
      : ['/categorias', categorySlug];
  }

  private orderFeaturedPrintedBooks(books: ShowcaseBookItem[]): ShowcaseBookItem[] {
    const priorityBySlug = new Map(PRIORITY_PHYSICAL_BOOK_SLUGS.map((slug, index) => [slug, index]));

    return books
      .map((book, originalIndex) => ({ book, originalIndex, priority: priorityBySlug.get(book.slug) }))
      .sort((left, right) => {
        const leftPriority = left.priority ?? Number.MAX_SAFE_INTEGER;
        const rightPriority = right.priority ?? Number.MAX_SAFE_INTEGER;
        return leftPriority - rightPriority || left.originalIndex - right.originalIndex;
      })
      .map(item => item.book);
  }

  getEbooks() {
    this._scBook
      .getNewestEbooks()
      .pipe(takeUntil(this._destroySubscribes$), catchError(() => of([] as Book[])))
      .subscribe((ebooks) => {
        this.ebooks = ebooks;
        this._cdr.markForCheck();
      });

    this._scBook
      .getRecentEbooksCount(7)
      .pipe(takeUntil(this._destroySubscribes$), catchError(() => of(null)))
      .subscribe((response) => {
        this.recentEbooksCount = response?.total || 0;
        this._cdr.markForCheck();
      });

  }

  ngOnDestroy() {
    this._browserShuffleTimeouts.forEach((timeout) => clearTimeout(timeout));
    this._destroySubscribes$.next();
    this._destroySubscribes$.complete();
  }
}
