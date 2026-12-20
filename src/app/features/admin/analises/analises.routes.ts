import { Routes } from '@angular/router';

/**
 * Rotas da área de análises, montadas em `/admin/analises` (ver app-routing.module.ts).
 *
 *   /admin/analises               → hub com os painéis
 *   /admin/analises/visao-geral   → audiência, busca, SEO e catálogo
 *   /admin/analises/engenharia   → saúde da plataforma: API, banco, dependências e VPS
 *   /admin/analises/downloads     → volume, limites e comportamento de downloads
 *   /admin/analises/onboarding    → jornadas de e-mail de boas-vindas
 *   /admin/analises/onboarding-legado → rollout da base anterior ao onboarding
 */
export const ANALISES_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./analises-hub/analises-hub.component').then((m) => m.AnalisesHubComponent),
  },
  {
    path: 'visao-geral',
    loadComponent: () =>
      import('./visao-geral/analise-visao-geral.component').then((m) => m.AnaliseVisaoGeralComponent),
  },
  {
    path: 'engenharia',
    loadComponent: () =>
      import('../engineering/engineering-dashboard.component').then((m) => m.EngineeringDashboardComponent),
  },
  {
    path: 'downloads',
    loadComponent: () =>
      import('./downloads/analise-downloads.component').then((m) => m.AnaliseDownloadsComponent),
  },
  {
    path: 'onboarding',
    loadComponent: () =>
      import('./onboarding/analise-onboarding.component').then((m) => m.AnaliseOnboardingComponent),
  },
  {
    path: 'onboarding-legado',
    loadComponent: () =>
      import('./onboarding-legado/analise-onboarding-legado.component').then((m) => m.AnaliseOnboardingLegadoComponent),
  },
];
