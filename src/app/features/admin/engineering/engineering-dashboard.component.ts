import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, TemplateRef, ViewChild } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, of, Subject, switchMap } from 'rxjs';
import { APP_CONFIG } from 'src/app/app-config.module';

type State = 'ok' | 'warning' | 'unhealthy' | 'noData' | 'unavailable' | 'stale' | 'disabled';
type WindowHours = 1 | 24 | 168;
type DashboardTab = 'api' | 'database' | 'infrastructure' | 'dependencies';
interface Signal<T> { state: State; source: string; checkedAt: string; data: T | null; }
interface Point { at: string; value: number; }
interface ApiLatency { p50Milliseconds: number | null; p95Milliseconds: number | null; p99Milliseconds: number | null; }
interface ApiRuntime { cpuCores: number | null; workingSetBytes: number | null; allocationBytesPerSecond: number | null; }
interface ApiTrendPoint { at: string; requestsPerSecond: number; p95Milliseconds: number | null; serverErrorsPerSecond: number; rateLimitedPerSecond: number; }
interface ApiRouteMetric { route: string; requests: number; p95Milliseconds: number | null; serverErrors: number; isInternal: boolean; }
interface ApiHttpStatusPoint {
  at: string;
  successfulResponsesPerSecond: number;
  redirectionsPerSecond: number;
  clientErrorsPerSecond: number;
  serverErrorsPerSecond: number;
}
interface ApiGc {
  gen0CollectionsPerMinute: number | null;
  gen1CollectionsPerMinute: number | null;
  gen2CollectionsPerMinute: number | null;
  heapBytes: number | null;
  largeObjectHeapBytes: number | null;
  pinnedObjectHeapBytes: number | null;
  fragmentationBytes: number | null;
  committedBytes: number | null;
  pausePercent: number | null;
}
interface ApiExperience {
  latency: Signal<ApiLatency>;
  runtime: Signal<ApiRuntime>;
  trend: Signal<ApiTrendPoint[]>;
  routes: Signal<ApiRouteMetric[]>;
  httpStatusHistory: Signal<ApiHttpStatusPoint[]>;
  gc: Signal<ApiGc>;
}
interface DatabasePressure {
  connections: number | null;
  activeSessions: number | null;
  waitingSessions: number | null;
  locks: number | null;
}
interface DatabaseEfficiency {
  cacheHitPercent: number | null;
  deadlocks: number | null;
  rollbacks: number | null;
  sizeBytes: number | null;
}
interface DatabaseTrendPoint {
  at: string;
  connections: number | null;
  cacheHitPercent: number | null;
  sizeBytes: number | null;
}
interface DatabaseStatement {
  queryId: string;
  totalSeconds: number;
  calls: number;
  averageMilliseconds: number | null;
  queryPreview: string | null;
}
interface DatabaseStatementDetail { queryId: string; query: string; }
interface DatabaseExperience {
  pressure: Signal<DatabasePressure>;
  efficiency: Signal<DatabaseEfficiency>;
  trend: Signal<DatabaseTrendPoint[]>;
  statements: Signal<DatabaseStatement[]>;
}
interface InfrastructureCapacity {
  cpuPercent: number | null;
  memoryTotalBytes: number | null;
  memoryAvailableBytes: number | null;
  swapTotalBytes: number | null;
  swapFreeBytes: number | null;
  diskTotalBytes: number | null;
  diskAvailableBytes: number | null;
  ioWaitPercent: number | null;
  load1: number | null;
  load5: number | null;
  load15: number | null;
}
interface InfrastructureTrendPoint {
  at: string;
  cpuPercent: number | null;
  memoryUsedBytes: number | null;
  diskUsedBytes: number | null;
  networkReceiveBytesPerSecond: number | null;
  networkTransmitBytesPerSecond: number | null;
}
interface ContainerUsage {
  name: string;
  cpuPercent: number | null;
  memoryBytes: number | null;
  networkReceiveBytesPerSecond: number | null;
  networkTransmitBytesPerSecond: number | null;
  ioBytesPerSecond: number | null;
  startedAt: string | null;
}
interface InfrastructureExperience {
  capacity: Signal<InfrastructureCapacity>;
  trend: Signal<InfrastructureTrendPoint[]>;
  containers: Signal<ContainerUsage[]>;
}
interface Dependency {
  name: string;
  impact: string;
  state: State;
  source: string;
  checkedAt: string;
  latencyMilliseconds?: number | null;
  checksInWindow?: number;
  failedChecksInWindow?: number;
  measures?: Record<string, number>;
  note?: string | null;
}
interface Snapshot {
  from: string;
  to: string;
  api: Signal<{requests: number; serverErrors: number; rateLimited: number}>;
  latency: Signal<{value: number}>;
  database: Signal<{durationMs: number}>;
  cpu: Signal<Point[]>;
  memory: Signal<Point[]>;
  dependencies: Dependency[];
  lastBackup: Signal<{value: number}>;
  lastRestore: Signal<{value: number}>;
  apiExperience?: ApiExperience;
  databaseExperience?: DatabaseExperience;
  infrastructureExperience?: InfrastructureExperience;
}

const TIME = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
const DATE_TIME = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo',
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const EMPTY_API_EXPERIENCE: ApiExperience = {
  latency: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null},
  runtime: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null},
  trend: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null},
  routes: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null},
  httpStatusHistory: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null},
  gc: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null}
};
const EMPTY_DATABASE_EXPERIENCE: DatabaseExperience = {
  pressure: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null},
  efficiency: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null},
  trend: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null},
  statements: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null}
};
const EMPTY_INFRASTRUCTURE_EXPERIENCE: InfrastructureExperience = {
  capacity: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null},
  trend: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null},
  containers: {state: 'noData', source: 'Grafana Prometheus', checkedAt: '', data: null}
};

@Component({
  selector: 'app-engineering-dashboard',
  standalone: true,
  imports: [DecimalPipe, RouterLink, MatButtonModule, MatDialogModule],
  templateUrl: './engineering-dashboard.component.html',
  styleUrl: './engineering-dashboard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EngineeringDashboardComponent {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);
  private readonly destroyRef = inject(DestroyRef);
  readonly dialog = inject(MatDialog);
  private readonly requests = new Subject<WindowHours>();

  @ViewChild('statementDialog') statementDialog!: TemplateRef<unknown>;

  readonly windows: {value: WindowHours; label: string}[] = [
    {value: 1, label: '1 h'}, {value: 24, label: '24 h'}, {value: 168, label: '7 dias'}
  ];
  readonly window = signal<WindowHours>(24);
  readonly snapshot = signal<Snapshot | null>(null);
  readonly loading = signal(true);
  readonly unavailable = signal(false);
  readonly cursor = signal(100);
  readonly activeTab = signal<DashboardTab>('api');
  readonly showInternalRoutes = signal(false);
  readonly selectedStatement = signal<DatabaseStatement | null>(null);
  readonly statementDetail = signal<DatabaseStatementDetail | null>(null);
  readonly statementLoading = signal(false);
  readonly statementUnavailable = signal(false);
  readonly tabs: {id: DashboardTab; label: string}[] = [
    {id: 'api', label: 'API'},
    {id: 'database', label: 'Banco de dados'},
    {id: 'infrastructure', label: 'Infraestrutura'},
    {id: 'dependencies', label: 'Dependências'}
  ];

  constructor() {
    this.requests.pipe(
      switchMap(hours => this.http.get<Snapshot>(
        `${this.config.apiEndpoint}/engineering/overview`, { params: { hours } }
      ).pipe(map(snapshot => ({snapshot, failed: false})),
             catchError(() => of({snapshot: null, failed: true})))),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(result => {
      this.snapshot.set(result.snapshot);
      this.unavailable.set(result.failed);
      this.loading.set(false);
    });
    this.load(24);
  }

  load(hours: WindowHours) {
    this.window.set(hours);
    this.loading.set(true);
    this.unavailable.set(false);
    this.snapshot.set(null);
    this.cursor.set(100);
    this.requests.next(hours);
  }

  stateLabel(state: State, healthy = 'Operacional') {
    return {ok: healthy, warning: 'Degradado', unhealthy: 'Falha', disabled: 'Não usado',
      noData: 'Sem dados', unavailable: 'Consulta indisponível', stale: 'Dados atrasados'}[state];
  }

  formatTime(value: string, date = true) {
    return (date ? DATE_TIME : TIME).format(new Date(value));
  }

  epochTime(value: number | undefined) {
    return value && value <= Date.now() / 1000 ? DATE_TIME.format(new Date(value * 1000)) : 'Sem dados';
  }

  dependencyFacts(dependency: Dependency) {
    const measures = dependency.measures ?? {};
    if (dependency.name.includes('Filas')) {
      return [
        `${measures.queues ?? 0} fila${measures.queues === 1 ? '' : 's'} configurada${measures.queues === 1 ? '' : 's'}`,
        `${measures.visible ?? 0} aguardando`,
        `${measures.inFlight ?? 0} em processamento`,
        `${measures.delayed ?? 0} atrasada${measures.delayed === 1 ? '' : 's'}`
      ];
    }
    if (dependency.checksInWindow) {
      return [
        `${dependency.checksInWindow} coleta${dependency.checksInWindow === 1 ? '' : 's'} na janela`,
        dependency.failedChecksInWindow ? `${dependency.failedChecksInWindow} com falha` : 'Nenhuma falha na janela'
      ];
    }
    return [];
  }

  dependencyLatency(value: number | null | undefined) {
    if (value === null || value === undefined) return null;
    return value < 1000 ? `${Math.round(value)} ms` : `${(value / 1000).toLocaleString('pt-BR', {maximumFractionDigits: 1})} s`;
  }

  percentage(errors: number, total: number) {
    return total > 0 ? 100 * errors / total : null;
  }

  selectedTime(data: Snapshot) {
    const start = Date.parse(data.from), end = Date.parse(data.to);
    return new Date(start + (end - start) * this.cursor() / 100).toISOString();
  }

  selectedValue(points: Point[] | null, data: Snapshot) {
    const at = Date.parse(this.selectedTime(data));
    const maxGap = 2 * Math.max(60000, this.window() * 20000);
    const nearest = (points ?? []).reduce<Point | null>((best, p) =>
      !best || Math.abs(Date.parse(p.at) - at) < Math.abs(Date.parse(best.at) - at) ? p : best, null);
    return nearest && Math.abs(Date.parse(nearest.at) - at) <= maxGap ? nearest.value : null;
  }

  chartMax(points: Point[] | null, memory: boolean) {
    return memory ? Math.max(1, Math.ceil(Math.max(0, ...(points ?? []).map(p => p.value)))) : 100;
  }

  chartPath(points: Point[] | null, data: Snapshot, max: number) {
    const end = Date.parse(data.to), start = Date.parse(data.from), span = end - start;
    const maxGap = 2 * Math.max(60000, this.window() * 20000);
    let previous = -Infinity;
    return (points ?? []).map(p => {
      const at = Date.parse(p.at);
      const x = Math.max(1, Math.min(599, (at - start) / span * 598 + 1));
      const y = 99 - Math.min(1, p.value / max) * 98;
      const command = at - previous > maxGap ? 'M' : 'L';
      previous = at;
      return `${command}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
  }

  apiExperience(data: Snapshot): ApiExperience {
    return {...EMPTY_API_EXPERIENCE, ...(data.apiExperience ?? {})};
  }

  databaseExperience(data: Snapshot): DatabaseExperience {
    return {...EMPTY_DATABASE_EXPERIENCE, ...(data.databaseExperience ?? {})};
  }

  infrastructureExperience(data: Snapshot): InfrastructureExperience {
    return {...EMPTY_INFRASTRUCTURE_EXPERIENCE, ...(data.infrastructureExperience ?? {})};
  }

  apiStatus(data: Snapshot) {
    const traffic = data.api.data;
    if (traffic && traffic.serverErrors > 0) return {state: 'warning' as State, label: 'Atenção'};
    if (this.apiExperience(data).latency.data) return {state: 'ok' as State, label: 'Experiência monitorada'};
    return {state: data.api.state, label: this.stateLabel(data.api.state, 'Com tráfego')};
  }

  apiChartMax(points: ApiTrendPoint[], metric: 'requests' | 'latency') {
    const values = points.map(point => metric === 'requests' ? point.requestsPerSecond : point.p95Milliseconds ?? 0);
    return Math.max(metric === 'latency' ? 100 : .1, ...values) * 1.12;
  }

  apiChartPath(points: ApiTrendPoint[], metric: 'requests' | 'latency') {
    if (points.length === 0) return '';
    const max = this.apiChartMax(points, metric);
    return points.map((point, index) => {
      const value = metric === 'requests' ? point.requestsPerSecond : point.p95Milliseconds ?? 0;
      const x = points.length === 1 ? 300 : index / (points.length - 1) * 598 + 1;
      const y = 99 - Math.min(1, value / max) * 98;
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
  }

  statusHistoryMax(points: ApiHttpStatusPoint[]) {
    return Math.max(.1, ...points.flatMap(point => [point.successfulResponsesPerSecond, point.redirectionsPerSecond,
      point.clientErrorsPerSecond, point.serverErrorsPerSecond])) * 1.12;
  }

  statusHistoryPath(points: ApiHttpStatusPoint[], status: 'success' | 'redirect' | 'clientError' | 'serverError') {
    if (points.length === 0) return '';
    const max = this.statusHistoryMax(points);
    const valueFor = (point: ApiHttpStatusPoint) => ({success: point.successfulResponsesPerSecond,
      redirect: point.redirectionsPerSecond, clientError: point.clientErrorsPerSecond,
      serverError: point.serverErrorsPerSecond})[status];
    return points.map((point, index) => {
      const x = points.length === 1 ? 300 : index / (points.length - 1) * 598 + 1;
      const y = 99 - Math.min(1, valueFor(point) / max) * 98;
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
  }

  gcFragmentation(gc: ApiGc) {
    return gc.heapBytes && gc.fragmentationBytes !== null ? 100 * gc.fragmentationBytes / gc.heapBytes : null;
  }

  visibleRoutes(data: Snapshot) {
    const routes = this.apiExperience(data).routes.data ?? [];
    return routes.filter(route => this.showInternalRoutes() || !route.isInternal).slice(0, 8);
  }

  databaseStatus(data: Snapshot) {
    const experience = this.databaseExperience(data);
    const pressure = experience.pressure.data;
    const efficiency = experience.efficiency.data;
    if ((pressure?.waitingSessions ?? 0) > 0 || (efficiency?.deadlocks ?? 0) > 0)
      return {state: 'warning' as State, label: 'Atenção'};
    if (pressure) return {state: 'ok' as State, label: 'Sob controle'};
    return {state: experience.pressure.state, label: this.stateLabel(experience.pressure.state, 'Monitorado')};
  }

  databaseChartMax(points: DatabaseTrendPoint[], metric: 'connections' | 'size') {
    const values = points.map(point => metric === 'connections' ? point.connections ?? 0 : point.sizeBytes ?? 0);
    return Math.max(metric === 'connections' ? 1 : 1048576, ...values) * 1.12;
  }

  databaseChartPath(points: DatabaseTrendPoint[], metric: 'connections' | 'size') {
    if (points.length === 0) return '';
    const max = this.databaseChartMax(points, metric);
    return points.map((point, index) => {
      const value = metric === 'connections' ? point.connections ?? 0 : point.sizeBytes ?? 0;
      const x = points.length === 1 ? 300 : index / (points.length - 1) * 598 + 1;
      const y = 99 - Math.min(1, value / max) * 98;
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
  }

  infrastructureStatus(data: Snapshot) {
    const capacity = this.infrastructureExperience(data).capacity.data;
    if (!capacity) {
      const state = this.infrastructureExperience(data).capacity.state;
      return {state, label: this.stateLabel(state, 'Monitorada')};
    }
    const memory = this.usedPercent(capacity.memoryTotalBytes, capacity.memoryAvailableBytes);
    const disk = this.usedPercent(capacity.diskTotalBytes, capacity.diskAvailableBytes);
    const swap = this.usedPercent(capacity.swapTotalBytes, capacity.swapFreeBytes);
    const saturated = (capacity.cpuPercent ?? 0) >= 92 || (memory ?? 0) >= 92 || (disk ?? 0) >= 90
      || (capacity.ioWaitPercent ?? 0) >= 25 || (swap ?? 0) >= 50;
    const attention = (capacity.cpuPercent ?? 0) >= 80 || (memory ?? 0) >= 80 || (disk ?? 0) >= 80
      || (capacity.ioWaitPercent ?? 0) >= 10 || (swap ?? 0) >= 20;
    return saturated ? {state: 'unhealthy' as State, label: 'Saturação'}
      : attention ? {state: 'warning' as State, label: 'Atenção'}
      : {state: 'ok' as State, label: 'Com folga'};
  }

  usedPercent(total: number | null, free: number | null) {
    return total && free !== null ? Math.max(0, Math.min(100, 100 * (total - free) / total)) : null;
  }

  usedBytes(total: number | null, free: number | null) {
    return total !== null && free !== null ? Math.max(0, total - free) : null;
  }

  bytes(value: number | null | undefined, perSecond = false) {
    if (value === null || value === undefined) return '—';
    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
    let unit = 0, scaled = value;
    while (Math.abs(scaled) >= 1024 && unit < units.length - 1) { scaled /= 1024; unit++; }
    return `${scaled.toLocaleString('pt-BR', {maximumFractionDigits: unit < 2 ? 0 : 1})} ${units[unit]}${perSecond ? '/s' : ''}`;
  }

  age(value: string | null) {
    if (!value) return '—';
    const seconds = Math.max(0, (Date.now() - Date.parse(value)) / 1000);
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} h`;
    return `${Math.floor(seconds / 86400)} d`;
  }

  infrastructureChartMax(points: InfrastructureTrendPoint[], metric: 'cpu' | 'memory' | 'disk' | 'network') {
    const values = points.flatMap(point => metric === 'cpu' ? [point.cpuPercent ?? 0]
      : metric === 'memory' ? [point.memoryUsedBytes ?? 0]
      : metric === 'disk' ? [point.diskUsedBytes ?? 0]
      : [point.networkReceiveBytesPerSecond ?? 0, point.networkTransmitBytesPerSecond ?? 0]);
    return Math.max(metric === 'cpu' ? 10 : 1, ...values) * 1.12;
  }

  infrastructureChartPath(points: InfrastructureTrendPoint[], metric: 'cpu' | 'memory' | 'disk' | 'receive' | 'transmit') {
    if (points.length === 0) return '';
    const max = this.infrastructureChartMax(points, metric === 'receive' || metric === 'transmit' ? 'network' : metric);
    const value = (point: InfrastructureTrendPoint) => metric === 'cpu' ? point.cpuPercent ?? 0
      : metric === 'memory' ? point.memoryUsedBytes ?? 0 : metric === 'disk' ? point.diskUsedBytes ?? 0
      : metric === 'receive' ? point.networkReceiveBytesPerSecond ?? 0 : point.networkTransmitBytesPerSecond ?? 0;
    return points.map((point, index) => {
      const x = points.length === 1 ? 300 : index / (points.length - 1) * 598 + 1;
      const y = 99 - Math.min(1, value(point) / max) * 98;
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
  }

  openStatement(statement: DatabaseStatement) {
    this.selectedStatement.set(statement);
    this.statementDetail.set(null);
    this.statementUnavailable.set(false);
    this.statementLoading.set(true);
    this.dialog.open(this.statementDialog, {width: 'min(900px, calc(100vw - 32px))', maxWidth: '100vw', maxHeight: '86vh'});
    this.http.get<DatabaseStatementDetail>(
      `${this.config.apiEndpoint}/engineering/database/statements/${encodeURIComponent(statement.queryId)}`
    ).pipe(catchError(() => {
      this.statementUnavailable.set(true);
      return of(null);
    })).subscribe(detail => {
      this.statementDetail.set(detail);
      this.statementLoading.set(false);
    });
  }

  sqlHtml(query: string) {
    const escaped = query.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const formatted = escaped.replace(/\s+/g, ' ').trim()
      .replace(/\b(FROM|WHERE|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET|RETURNING|VALUES|SET|JOIN|LEFT JOIN|RIGHT JOIN|INNER JOIN|UNION ALL|UNION)\b/gi, '\n$1')
      .replace(/\b(AND|OR)\b/gi, '\n  $1');
    return formatted
      .replace(/\b(SELECT|INSERT INTO|UPDATE|DELETE FROM|FROM|WHERE|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET|RETURNING|VALUES|SET|JOIN|LEFT JOIN|RIGHT JOIN|INNER JOIN|UNION ALL|UNION|AND|OR|AS|ON)\b/gi, '<span class="sql-keyword">$1</span>')
      .replace(/(\$\d+)/g, '<span class="sql-parameter">$1</span>');
  }
}
