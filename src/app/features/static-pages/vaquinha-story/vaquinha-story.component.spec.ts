import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { RouterTestingModule } from '@angular/router/testing';

import { GoogleAnalyticsService } from 'src/app/core/services/analytics/google-analytics.service';
import { SeoService } from 'src/app/core/services/seo/seo.service';
import { VaquinhaStoryComponent } from './vaquinha-story.component';

describe('VaquinhaStoryComponent', () => {
  let fixture: ComponentFixture<VaquinhaStoryComponent>;
  let analytics: jasmine.SpyObj<GoogleAnalyticsService>;
  let seo: jasmine.SpyObj<SeoService>;

  beforeEach(async () => {
    analytics = jasmine.createSpyObj<GoogleAnalyticsService>('GoogleAnalyticsService', ['sendEvent']);
    seo = jasmine.createSpyObj<SeoService>('SeoService', ['generateTags', 'addStructuredData']);

    await TestBed.configureTestingModule({
      declarations: [VaquinhaStoryComponent],
      imports: [RouterTestingModule],
      providers: [
        { provide: GoogleAnalyticsService, useValue: analytics },
        { provide: SeoService, useValue: seo },
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(VaquinhaStoryComponent);
    fixture.detectChanges();
  });

  it('sets a shareable canonical route and campaign Open Graph image', () => {
    expect(seo.generateTags).toHaveBeenCalledWith(jasmine.objectContaining({
      path: '/historia/um-livro-virou-treze',
      image: 'https://www.sharebook.com.br/assets/img/campaign/vaquinha-um-livro-virou-treze.jpg',
    }));
  });

  it('records a visit to the celebration story', () => {
    expect(analytics.sendEvent).toHaveBeenCalledWith('vakinha_story_page_view', {
      campaign: 'vaquinha_um_livro_virou_treze',
      page: 'historia_um_livro_virou_treze',
    });
  });
});
