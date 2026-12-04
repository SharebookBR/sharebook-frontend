import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Inject,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  PLATFORM_ID,
  QueryList,
  SimpleChanges,
  ViewChild,
  ViewChildren,
  ChangeDetectionStrategy
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Subscription } from 'rxjs';

import { BookCardInput } from '../book-card/book-card.component';

export interface BookShelfSelection {
  book: BookCardInput;
  position: number;
}

export type BookShelfAppearance = 'default' | 'recommendations';

@Component({
    selector: 'app-book-shelf',
    templateUrl: './book-shelf.component.html',
    styleUrls: ['./book-shelf.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class BookShelfComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() title = '';
  @Input() description = '';
  @Input() books: BookCardInput[] = [];
  @Input() moreLink: string | any[];
  @Input() moreLabel = 'Ver tudo';
  @Input() badgeText = '';
  @Input() appearance: BookShelfAppearance = 'default';
  @Input() ariaLabel = 'Livros';
  @Input() showDownloadCount = false;

  @Output() bookSelected = new EventEmitter<BookShelfSelection>();
  @Output() bookImpressed = new EventEmitter<BookShelfSelection>();

  @ViewChild('track') private trackRef: ElementRef<HTMLElement>;
  @ViewChildren('bookItem') private bookItems: QueryList<ElementRef<HTMLElement>>;

  leftDisabled = true;
  rightDisabled = true;

  private viewInitialized = false;
  private arrowUpdateTimer: ReturnType<typeof setTimeout>;
  private scrollResetTimer: ReturnType<typeof setTimeout>;
  private impressionObserver?: IntersectionObserver;
  private bookItemsChangesSubscription?: Subscription;
  private impressedBookSlugs = new Set<string>();

  constructor(@Inject(PLATFORM_ID) private readonly _platformId: object) {}

  ngAfterViewInit(): void {
    this.viewInitialized = true;
    this.scheduleArrowUpdate();

    if (isPlatformBrowser(this._platformId)) {
      this.bookItemsChangesSubscription = this.bookItems.changes.subscribe(() => this.observeVisibleBooks());
      this.observeVisibleBooks();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes.books && this.viewInitialized) {
      this.scheduleScrollReset();
    }
  }

  ngOnDestroy(): void {
    if (this.arrowUpdateTimer) {
      clearTimeout(this.arrowUpdateTimer);
    }
    if (this.scrollResetTimer) {
      clearTimeout(this.scrollResetTimer);
    }
    this.impressionObserver?.disconnect();
    this.bookItemsChangesSubscription?.unsubscribe();
  }

  @HostListener('window:resize')
  onResize(): void {
    this.updateArrows();
  }

  scroll(direction: 'left' | 'right'): void {
    const track = this.trackRef?.nativeElement;
    if (!track) {
      return;
    }

    track.scrollBy({
      left: direction === 'right' ? 620 : -620,
      behavior: 'smooth',
    });
    this.scheduleArrowUpdate(400);
  }

  updateArrows(): void {
    const track = this.trackRef?.nativeElement;
    if (!track) {
      return;
    }

    this.leftDisabled = track.scrollLeft <= 2;
    this.rightDisabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
  }

  selectBook(book: BookCardInput, index: number): void {
    this.bookSelected.emit({ book, position: index + 1 });
  }

  trackBook(_index: number, book: BookCardInput): string {
    return book.slug;
  }

  private scheduleArrowUpdate(delay = 0): void {
    if (this.arrowUpdateTimer) {
      clearTimeout(this.arrowUpdateTimer);
    }

    this.arrowUpdateTimer = setTimeout(() => this.updateArrows(), delay);
  }

  private scheduleScrollReset(): void {
    if (this.scrollResetTimer) {
      clearTimeout(this.scrollResetTimer);
    }

    this.scrollResetTimer = setTimeout(() => {
      this.resetScrollPosition();
      this.updateArrows();
    });
  }

  private resetScrollPosition(): void {
    const track = this.trackRef?.nativeElement;
    if (!track) {
      return;
    }

    track.scrollLeft = 0;
  }

  private observeVisibleBooks(): void {
    if (!isPlatformBrowser(this._platformId) || typeof IntersectionObserver === 'undefined') {
      return;
    }

    this.impressionObserver?.disconnect();
    this.impressionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.5) {
            continue;
          }

          const position = Number((entry.target as HTMLElement).dataset.position);
          const book = this.books[position - 1];

          if (!book || this.impressedBookSlugs.has(book.slug)) {
            this.impressionObserver?.unobserve(entry.target);
            continue;
          }

          this.impressedBookSlugs.add(book.slug);
          this.bookImpressed.emit({ book, position });
          this.impressionObserver?.unobserve(entry.target);
        }
      },
      {
        threshold: 0.5,
      }
    );

    this.bookItems.forEach((item, index) => {
      const book = this.books[index];
      if (book && !this.impressedBookSlugs.has(book.slug)) {
        this.impressionObserver?.observe(item.nativeElement);
      }
    });
  }
}
