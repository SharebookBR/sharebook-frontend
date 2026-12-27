import { ChangeDetectorRef, TransferState } from '@angular/core';
import { of } from 'rxjs';
import { HomeComponent } from './home.component';
import { GoogleAnalyticsService } from 'src/app/core/services/analytics/google-analytics.service';

describe('HomeComponent campaign analytics', () => {
  const campaignParams = {
    placement: 'home_hero',
    campaign: 'vaquinha_um_livro_virou_treze',
    variant: 'celebration_violet_gold'
  };
  let analytics: jasmine.SpyObj<GoogleAnalyticsService>;

  function createComponent(platformId: any = 'browser'): HomeComponent {
    analytics = jasmine.createSpyObj<GoogleAnalyticsService>('GoogleAnalyticsService', ['sendEvent']);

    return new HomeComponent(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { markForCheck: () => undefined } as ChangeDetectorRef,
      { get: () => 1 } as unknown as TransferState,
      analytics,
      platformId
    );
  }

  beforeEach(() => sessionStorage.clear());

  it('records the banner view once per browser session', () => {
    const component = createComponent();

    (component as any).trackCampaignBannerView();
    (component as any).trackCampaignBannerView();

    expect(analytics.sendEvent).toHaveBeenCalledTimes(1);
    expect(analytics.sendEvent).toHaveBeenCalledWith('vakinha_banner_view', campaignParams);
  });

  it('records every explicit CTA click with the campaign context', () => {
    const component = createComponent();

    component.trackCampaignCtaClick();

    expect(analytics.sendEvent).toHaveBeenCalledWith('vakinha_cta_click', campaignParams);
  });

  it('records shelf impressions and clicks with placement and position', () => {
    const component = createComponent();
    const selection = {
      book: { slug: 'livro-fisico', title: 'Livro Físico' },
      position: 1,
    } as any;

    component.onShelfBookImpression('witches', selection);
    component.onShelfBookClick('witches', selection);

    expect(analytics.sendEvent).toHaveBeenCalledWith('shelf_witches_p1_impression', {
      book_title: 'Livro Físico',
      book_slug: 'livro-fisico',
      shelf_id: 'witches',
      position: 1,
    });
    expect(analytics.sendEvent).toHaveBeenCalledWith('shelf_witches_p1_click', {
      book_title: 'Livro Físico',
      book_slug: 'livro-fisico',
      shelf_id: 'witches',
      position: 1,
    });
  });

  it('records child shelf impressions and clicks with placement and position', () => {
    const component = createComponent();
    const selection = {
      book: { slug: 'livro-infantil', title: 'Livro Infantil' },
      position: 1,
    } as any;

    component.onShelfBookImpression('children', selection);
    component.onShelfBookClick('children', selection);

    expect(analytics.sendEvent).toHaveBeenCalledWith('shelf_children_p1_impression', {
      book_title: 'Livro Infantil',
      book_slug: 'livro-infantil',
      shelf_id: 'children',
      position: 1,
    });
    expect(analytics.sendEvent).toHaveBeenCalledWith('shelf_children_p1_click', {
      book_title: 'Livro Infantil',
      book_slug: 'livro-infantil',
      shelf_id: 'children',
      position: 1,
    });
  });

  it('loads only ebooks from the Infantil & Juvenil category tree', () => {
    const component = createComponent();
    const categoryService = (component as any)._categoryService;
    const bookService = (component as any)._scBook;
    categoryService.getBySlug = jasmine.createSpy().and.returnValue(of({ id: 'infantil-root' }));
    bookService.getBooksByCategoryTreeId = jasmine.createSpy().and.returnValue(of({
      items: [
        { title: 'Digital', type: 'Eletronic' },
        { title: 'Físico', type: 'Printed' },
      ]
    }));

    component.getChildrenShowcase();

    expect(bookService.getBooksByCategoryTreeId).toHaveBeenCalledWith('infantil-root', 1, 100);
    expect(component.childrenShowcase.map((book) => book.title)).toEqual(['Digital']);
  });

  it('puts the measured physical winners before the normal ordering', () => {
    const component = createComponent();
    const books = [
      { slug: 'normal-mais-recente', title: 'Normal mais recente' },
      { slug: 'bill-gates-x-bill-gates-o-pensamento-do-maior', title: 'Bill Gates x Bill Gates' },
      { slug: 'o-hobbit', title: 'O Hobbit' },
      { slug: 'a-paciente-silenciosa', title: 'A Paciente Silenciosa' },
      { slug: 'normal-anterior', title: 'Normal anterior' },
    ] as any;

    const ordered = (component as any).orderFeaturedPrintedBooks(books);

    expect(ordered.map((book: any) => book.slug)).toEqual([
      'bill-gates-x-bill-gates-o-pensamento-do-maior',
      'a-paciente-silenciosa',
      'o-hobbit',
      'normal-mais-recente',
      'normal-anterior',
    ]);
  });

  it('keeps the three dangerous-love winners at the front after every selection', () => {
    const component = createComponent();
    const tagService = (component as any)._tagService;
    tagService.getBooksByTag = () => of({
      items: [
        { slug: 'outro', title: 'Outro' },
        { slug: 'carmilla', title: 'Carmilla' },
        { slug: 'dom-casmurro_copy2', title: 'Dom Casmurro' },
        { slug: 'o-fantasma-da-opera', title: 'O Fantasma da Ópera' },
      ]
    });

    component.getDangerousLoveShowcase();

    expect(component.dangerousLoveShowcase.slice(0, 3).map(book => book.slug)).toEqual([
      'dom-casmurro_copy2',
      'o-fantasma-da-opera',
      'carmilla'
    ]);
  });

  it('keeps Bruxa por Acaso at the front of the witches showcase', () => {
    const component = createComponent();
    const categoryService = (component as any)._categoryService;
    const bookService = (component as any)._scBook;
    categoryService.getByHierarchySlugs = jasmine.createSpy().and.returnValue(of({ id: 'witches-category' }));
    bookService.getBooksByCategoryId = jasmine.createSpy().and.returnValue(of({
      items: [
        { slug: 'outra-bruxa', title: 'Outra Bruxa' },
        { slug: 'bruxa-por-acaso-o-gala-de-milhoes', title: 'Bruxa por Acaso e o Galã de Milhões' },
      ]
    }));

    component.getWitchesShowcase();

    expect(component.witchesShowcase[0].slug).toBe('bruxa-por-acaso-o-gala-de-milhoes');
  });

  it('does not attempt a banner view during SSR', () => {
    const component = createComponent('server');

    (component as any).trackCampaignBannerView();

    expect(analytics.sendEvent).not.toHaveBeenCalled();
  });

  it('keeps the Hunger Games showcase in publication order', () => {
    const component = createComponent();
    const tagService = (component as any)._tagService;
    tagService.getBooksByTag = () => of({
      items: [
        { title: 'Amanhecer na Colheita' },
        { title: 'Jogos Vorazes' },
        { title: 'A Esperança' },
        { title: 'Em Chamas' },
        { title: 'A Cantiga dos Pássaros e das Serpentes' }
      ]
    });

    component.getHungerGamesShowcase();

    expect(component.hungerGamesShowcase.map((book) => book.title)).toEqual([
      'Jogos Vorazes',
      'Em Chamas',
      'A Esperança',
      'A Cantiga dos Pássaros e das Serpentes',
      'Amanhecer na Colheita'
    ]);
  });
});
