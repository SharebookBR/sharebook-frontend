import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { APP_CONFIG } from 'src/app/app-config.module';
import { EngineeringDashboardComponent } from './engineering-dashboard.component';

const origin = 'http://example.test/api';
const time = '2026-12-18T17:00:00Z';
const noData = { state: 'noData', source: 'Fonte', checkedAt: time, data: null };
const snapshot = {
  from: '2026-12-17T17:00:00Z', to: time,
  api: {...noData, state: 'ok', data: {requests: 100, serverErrors: 0, rateLimited: 2}},
  latency: noData, database: noData, cpu: noData, memory: noData,
  lastBackup: noData, lastRestore: noData,
  dependencies: [{name: 'S3', impact: 'Arquivos', ...noData}]
};

describe('EngineeringDashboardComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EngineeringDashboardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: APP_CONFIG, useValue: { apiEndpoint: origin } }]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('renders real counts and does not mark missing data as healthy', () => {
    const fixture = TestBed.createComponent(EngineeringDashboardComponent);
    http.expectOne(origin + '/engineering/overview?hours=24').flush(snapshot);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('100 requisições');
    expect(page.textContent).toContain('2 respostas 429');
    expect(page.textContent).toContain('Sem dados');
    expect(page.textContent).not.toContain('Conexão OK');
  });

  it('changes the time window and shows unavailable instead of fake zero', () => {
    const fixture = TestBed.createComponent(EngineeringDashboardComponent);
    http.expectOne(origin + '/engineering/overview?hours=24').flush(snapshot);
    fixture.componentInstance.load(1);
    http.expectOne(origin + '/engineering/overview?hours=1').flush({}, {status: 503, statusText: 'Unavailable'});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Não foi possível abrir o painel');
    expect(fixture.nativeElement.textContent).not.toContain('100 requisições');
  });

  it('labels a stale sample separately', () => {
    const fixture = TestBed.createComponent(EngineeringDashboardComponent);
    http.expectOne(origin + '/engineering/overview?hours=24').flush({...snapshot, cpu: {...noData,
      state:'stale', data:[{at: time, value: 12}]}});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Dados atrasados');
  });
});
