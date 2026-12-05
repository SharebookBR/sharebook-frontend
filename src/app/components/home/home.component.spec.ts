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

  it('records physical shelf impressions and clicks with the selected book', () => {
    const component = createComponent();
    const selection = {
      book: { slug: 'livro-fisico', title: 'Livro Físico' },
      position: 1,
    } as any;

    component.onPhysicalShelfBookImpression(selection);
    component.onPhysicalShelfBookClick(selection);

    expect(analytics.sendEvent).toHaveBeenCalledWith('physical_shelf_book_impression', {
      book_title: 'Livro Físico',
      book_slug: 'livro-fisico',
    });
    expect(analytics.sendEvent).toHaveBeenCalledWith('physical_shelf_book_click', {
      book_title: 'Livro Físico',
      book_slug: 'livro-fisico',
    });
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
