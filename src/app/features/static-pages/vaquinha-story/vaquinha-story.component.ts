import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';

import { GoogleAnalyticsService } from 'src/app/core/services/analytics/google-analytics.service';
import { SeoService } from 'src/app/core/services/seo/seo.service';

@Component({
  selector: 'app-vaquinha-story',
  templateUrl: './vaquinha-story.component.html',
  styleUrls: ['./vaquinha-story.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class VaquinhaStoryComponent implements OnInit {
  private readonly analyticsParams = {
    campaign: 'vaquinha_um_livro_virou_treze',
    page: 'historia_um_livro_virou_treze',
  };

  constructor(
    private readonly seo: SeoService,
    private readonly analytics: GoogleAnalyticsService,
    @Inject(PLATFORM_ID) private readonly platformId: object,
  ) {}

  ngOnInit(): void {
    this.seo.generateTags({
      title: 'Um livro virou treze',
      description:
        'A comunidade do Sharebook transformou uma solicitação de O Código Da Vinci em mais 12 exemplares. Conheça a história da nossa primeira vaquinha bem-sucedida.',
      image: 'https://www.sharebook.com.br/assets/img/campaign/vaquinha-um-livro-virou-treze.jpg',
      path: '/historia/um-livro-virou-treze',
      ogType: 'article',
    });
    this.seo.addStructuredData({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: 'Um livro virou treze',
      description:
        'A comunidade do Sharebook viabilizou mais 12 exemplares de O Código Da Vinci para pessoas que já tinham solicitado o livro.',
      mainEntityOfPage: 'https://www.sharebook.com.br/historia/um-livro-virou-treze',
      image: 'https://www.sharebook.com.br/assets/img/campaign/vaquinha-um-livro-virou-treze.jpg',
      publisher: {
        '@type': 'Organization',
        name: 'Sharebook',
        url: 'https://www.sharebook.com.br/',
      },
    });

    if (isPlatformBrowser(this.platformId)) {
      this.analytics.sendEvent('vakinha_story_page_view', this.analyticsParams);
    }
  }
}
