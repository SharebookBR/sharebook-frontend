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
    expect(page.textContent).toContain('100');
    expect(page.textContent).toContain('requisições na janela');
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

  it('shows host capacity and every observed container from Prometheus', () => {
    const fixture = TestBed.createComponent(EngineeringDashboardComponent);
    const infrastructureExperience = {
      capacity: {...noData, state: 'ok', data: {cpuPercent: 24, memoryTotalBytes: 8589934592,
        memoryAvailableBytes: 4294967296, swapTotalBytes: 2147483648, swapFreeBytes: 2147483648,
        diskTotalBytes: 107374182400, diskAvailableBytes: 64424509440, ioWaitPercent: .2,
        load1: .4, load5: .3, load15: .2}},
      trend: {...noData, state: 'ok', data: [{at: time, cpuPercent: 24, memoryUsedBytes: 4294967296,
        diskUsedBytes: 42949672960, networkReceiveBytesPerSecond: 2000, networkTransmitBytesPerSecond: 1000}]},
      containers: {...noData, state: 'ok', data: [{name: 'sharebook-api', cpuPercent: 2.5,
        memoryBytes: 340000000, networkReceiveBytesPerSecond: 100, networkTransmitBytesPerSecond: 200,
        ioBytesPerSecond: 0, startedAt: time}, {name: 'coolify', cpuPercent: .5, memoryBytes: 120000000,
        networkReceiveBytesPerSecond: 0, networkTransmitBytesPerSecond: 0, ioBytesPerSecond: 0, startedAt: time}]}
    };
    http.expectOne(origin + '/engineering/overview?hours=24').flush({...snapshot, infrastructureExperience});
    fixture.componentInstance.activeTab.set('infrastructure');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Com folga');
    expect(fixture.nativeElement.textContent).toContain('sharebook-api');
    expect(fixture.nativeElement.textContent).toContain('coolify');
  });

  it('shows dependency evidence without pretending disabled queues are healthy', () => {
    const fixture = TestBed.createComponent(EngineeringDashboardComponent);
    const dependencies = [
      {name: 'S3 / PDFs', impact: 'Entrega dos ebooks', state: 'ok', source: 'AWS S3', checkedAt: time,
        latencyMilliseconds: 42, checksInWindow: 4, failedChecksInWindow: 0, measures: {}, note: 'Leitura read-only.'},
      {name: 'Filas SQS', impact: 'Envio assíncrono de e-mail', state: 'disabled', source: 'AWS SQS', checkedAt: time,
        checksInWindow: 4, failedChecksInWindow: 0, measures: {}, note: 'Filas SQS estão desativadas nesta produção.'}
    ];
    http.expectOne(origin + '/engineering/overview?hours=24').flush({...snapshot, dependencies});
    fixture.componentInstance.activeTab.set('dependencies');
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('42 ms');
    expect(page.textContent).toContain('Não usado');
    expect(page.textContent).toContain('Backup enviado não prova restauração');
  });

  it('shows product routes first and reveals internal routes only on demand', () => {
    const fixture = TestBed.createComponent(EngineeringDashboardComponent);
    const apiExperience = {
      latency: {...noData, state: 'ok', data: {p50Milliseconds: 40, p95Milliseconds: 90, p99Milliseconds: 130}},
      runtime: noData,
      trend: {...noData, state: 'ok', data: [{at: time, requestsPerSecond: 1, p95Milliseconds: 90, serverErrorsPerSecond: 0, rateLimitedPerSecond: 0}]},
      routes: {...noData, state: 'ok', data: [
        {route: 'api/Book/Slug/{slug}', requests: 40, p95Milliseconds: 90, serverErrors: 0, isInternal: false},
        {route: 'api/Operations/JobExecutor', requests: 5, p95Milliseconds: 2400, serverErrors: 0, isInternal: true}
      ]},
      httpStatusHistory: {...noData, state: 'ok', data: [{at: time, successfulResponsesPerSecond: 1,
        redirectionsPerSecond: 0, clientErrorsPerSecond: .1, serverErrorsPerSecond: 0}]},
      gc: {...noData, state: 'ok', data: {gen0CollectionsPerMinute: 12, gen1CollectionsPerMinute: 2,
        gen2CollectionsPerMinute: 1, heapBytes: 104857600, largeObjectHeapBytes: 10485760,
        pinnedObjectHeapBytes: 0, fragmentationBytes: 1048576, committedBytes: 120586240, pausePercent: .02}}
    };
    http.expectOne(origin + '/engineering/overview?hours=24').flush({...snapshot, apiExperience});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('api/Book/Slug/{slug}');
    expect(fixture.nativeElement.textContent).not.toContain('api/Operations/JobExecutor');

    fixture.componentInstance.showInternalRoutes.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('api/Operations/JobExecutor');

    const details = fixture.nativeElement.querySelectorAll('details') as NodeListOf<HTMLDetailsElement>;
    details[0].open = true;
    details[2].open = true;
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Histórico de status');
    expect(fixture.nativeElement.textContent).toContain('GC .NET');
    expect(fixture.nativeElement.textContent).toContain('LOH · objetos grandes');
  });

  it('renders database pressure separately from query efficiency', () => {
    const databaseExperience = {
      pressure: {...noData, state: 'ok', data: {connections: 3, activeSessions: 1, waitingSessions: 0, locks: 4}},
      efficiency: {...noData, state: 'ok', data: {cacheHitPercent: 99.4, deadlocks: 0, rollbacks: 2, sizeBytes: 104857600}},
      trend: {...noData, state: 'ok', data: [{at: time, connections: 3, cacheHitPercent: 99.4, sizeBytes: 104857600}]},
      statements: {...noData, state: 'ok', data: [{queryId: '42', queryPreview: 'SELECT "Id", "Title" FROM "Books" WHERE "Id" = $1', totalSeconds: 9, calls: 3, averageMilliseconds: 3000}]}
    };
    const fixture = TestBed.createComponent(EngineeringDashboardComponent);
    http.expectOne(origin + '/engineering/overview?hours=24').flush({...snapshot, databaseExperience});
    fixture.componentInstance.activeTab.set('database');
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('Conexões abertas');
    expect(page.textContent).toContain('99.4');
    expect(page.textContent).toContain('SELECT "Id", "Title" FROM "Books"');
    expect(page.textContent).toContain('Consultas que mais custaram');
  });
});
