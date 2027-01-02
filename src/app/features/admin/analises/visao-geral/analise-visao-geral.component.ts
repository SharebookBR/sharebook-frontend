import { Component, OnInit, OnDestroy, AfterViewInit, ElementRef, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { Chart, registerables } from 'chart.js';
import { environment } from 'src/environments/environment';

Chart.register(...registerables);

interface WeeklyPoint { label: string; value: number; }
interface BookMetric {
  path: string;
  title: string;
  count: number;
  type?: 'Printed' | 'Eletronic';
  isScheduled?: boolean;
}
interface PhysicalShelfBookMetric {
  slug: string;
  title: string;
  position?: number;
  impressions: number;
  clicks: number;
}
interface HomeShelfEntry {
  id: string;
  label: string;
  books: PhysicalShelfBookMetric[];
}
type PhysicalShelfSortColumn = 'position' | 'title' | 'impressions' | 'clicks' | 'ctr';
type SortDirection = 'asc' | 'desc';
interface PhysicalShelfSort {
  column: PhysicalShelfSortColumn;
  direction: SortDirection;
}
type OverviewTab = 'resumo' | 'busca' | 'livros' | 'vitrines' | 'conversao';
interface EventMetric { eventName: string; count: number; users: number; }
interface PrelaunchInterestFunnel { startDate: string; clicks: number; conversions: number; }
interface SearchTermMetric { term: string; count: number; users: number; }
interface SearchDeviceMetric { device: string; count: number; users: number; }
interface SearchAnalytics {
  totalSearches: number;
  users: number;
  distinctTerms: number;
  topTerms: SearchTermMetric[];
  devices: SearchDeviceMetric[];
}
interface SearchConsoleMetricSummary {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}
interface SearchConsoleDailyMetric {
  date: string;
  clicks: number;
  impressions: number;
}
interface SearchConsoleOpportunity extends SearchConsoleMetricSummary {
  query: string;
  page: string;
}
interface SearchConsoleAnalytics {
  available: boolean;
  startDate: string;
  endDate: string;
  current: SearchConsoleMetricSummary;
  previous: SearchConsoleMetricSummary;
  daily: SearchConsoleDailyMetric[];
  opportunities: SearchConsoleOpportunity[];
}
interface ReportWeek {
  key: string;
  startDate: string;
  endDate: string;
  previousWeekKey: string;
  isComplete: boolean;
}
interface WeekCalendar {
  currentWeekKey: string;
  weeks: ReportWeek[];
}
interface DashboardData {
  weekCalendar?: WeekCalendar;
  sessions: WeeklyPoint[];
  downloads: WeeklyPoint[];
  totalDownloads: number;
  totalLogins: number;
  totalSignups: number;
  logins: WeeklyPoint[];
  signups: WeeklyPoint[];
  topBooksByViews: BookMetric[];
  topBooksByDownloads: BookMetric[];
  topBooksByViewsPerWeek: Record<string, BookMetric[]>;
  topBooksByDownloadsPerWeek: Record<string, BookMetric[]>;
  eventSummary: EventMetric[];
  eventSummaryPerWeek: Record<string, EventMetric[]>;
  physicalShelfBooks: PhysicalShelfBookMetric[];
  physicalShelfBooksPerWeek: Record<string, PhysicalShelfBookMetric[]>;
  homeShelfBooks?: Record<string, PhysicalShelfBookMetric[]>;
  homeShelfBooksPerWeek?: Record<string, Record<string, PhysicalShelfBookMetric[]>>;
  prelaunchInterestFunnel: PrelaunchInterestFunnel;
  searchAnalytics: SearchAnalytics;
  searchConsole?: SearchConsoleAnalytics;
}

@Component({
    selector: 'app-analise-visao-geral',
    templateUrl: './analise-visao-geral.component.html',
    styleUrls: ['./analise-visao-geral.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: true,
    imports: [CommonModule, FormsModule, RouterLink]
})
export class AnaliseVisaoGeralComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('chartSessions') chartSessionsRef: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartDownloads') chartDownloadsRef: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartLogins') chartLoginsRef: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartSignups') chartSignupsRef: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartRequests') chartRequestsRef: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartOrganic') chartOrganicRef: ElementRef<HTMLCanvasElement>;

  data: DashboardData | null = null;
  loading = true;
  error = false;
  selectedWeek = 'all';

  readonly tabs: { id: OverviewTab; label: string }[] = [
    { id: 'resumo', label: 'Resumo' },
    { id: 'busca', label: 'Busca' },
    { id: 'livros', label: 'Livros' },
    { id: 'vitrines', label: 'Vitrines da Home' },
    { id: 'conversao', label: 'Conversão' }
  ];
  activeTab: OverviewTab = 'resumo';
  searchSource: 'google' | 'site' = 'google';
  bookRanking: 'views' | 'downloads' = 'views';
  selectedShelfId = '';
  showAllShelfBooks = false;
  readonly shelfPreviewSize = 10;

  private chartSessions: Chart | null = null;
  private chartDownloads: Chart | null = null;
  private chartLogins: Chart | null = null;
  private chartSignups: Chart | null = null;
  private chartRequests: Chart | null = null;
  private chartOrganic: Chart | null = null;
  private destroy$ = new Subject<void>();
  private readonly physicalShelfSorts: Record<string, PhysicalShelfSort> = {};

  readonly BLUE = 'rgba(41,171,226,0.7)';
  readonly BLUE_DIM = 'rgba(41,171,226,0.2)';
  readonly BLUE_DL = 'rgba(41,171,226,0.35)';
  readonly BLUE_DIM2 = 'rgba(41,171,226,0.1)';
  readonly ORANGE = 'rgba(255,165,0,0.8)';
  readonly ORANGE_DL = 'rgba(255,165,0,0.5)';
  readonly BORDER = '#29abe2';
  readonly BORDER_OR = '#f0a000';
  private readonly homeShelfLabels: Record<string, string> = {
    physical: 'Livros físicos',
    hunger_games: 'Jogos Vorazes',
    witches: 'Bruxas & Magia',
    children: 'Infantil & Juvenil',
    dangerous_love: 'Amores Perigosos',
    top_downloads_30d: 'Mais baixados — 30 dias',
    new_digital: 'Novidades digitais',
    weekly_surprise: 'Surpresa da semana'
  };

  constructor(private http: HttpClient) {}

  ngOnInit() {
    const hash = window.location.hash.slice(1);
    this.activeTab = this.tabs.find(tab => tab.id === hash)?.id ?? 'resumo';
    this.http.get<DashboardData>(`${environment.apiEndpoint}/analytics/dashboard`, { params: { isoWeeks: true } })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: data => {
          this.data = data;
          this.loading = false;
          this.selectedWeek = this.defaultWeek();
        },
        error: () => {
          this.loading = false;
          this.error = true;
        }
      });
  }

  ngAfterViewInit() {}

  ngAfterViewChecked() {
    if (this.data && !this.chartSessions) {
      this.buildCharts();
    }
    if (this.searchConsole.available && !this.chartOrganic) {
      this.buildOrganicChart();
    }
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
    this.chartSessions?.destroy();
    this.chartDownloads?.destroy();
    this.chartLogins?.destroy();
    this.chartSignups?.destroy();
    this.chartRequests?.destroy();
    this.chartOrganic?.destroy();
  }

  get allLabels(): string[] {
    if (!this.data) return [];
    // ISO payloads use the API's union of all weekly series and maps.
    if (this.data.weekCalendar) {
      return this.data.weekCalendar.weeks.map(week => week.key);
    }

    // Older backends ignore isoWeeks. Preserve their raw keys without assigning ISO dates.
    const { sessions, downloads, logins, signups, topBooksByViewsPerWeek,
      topBooksByDownloadsPerWeek, eventSummaryPerWeek, physicalShelfBooksPerWeek,
      homeShelfBooksPerWeek } = this.data;
    return [...new Set([
      ...[sessions, downloads, logins, signups].flatMap(series => (series ?? []).map(point => point.label)),
      ...[topBooksByViewsPerWeek, topBooksByDownloadsPerWeek, eventSummaryPerWeek,
        physicalShelfBooksPerWeek, homeShelfBooksPerWeek].flatMap(map => Object.keys(map ?? {}))
    ])].sort((a, b) => a.localeCompare(b));
  }

  private defaultWeek(): string {
    const current = this.data?.weekCalendar?.currentWeekKey;
    const options = this.weekOptions;
    return current && options.includes(current) ? current : options[0] ?? 'all';
  }

  get sessionsMap(): Record<string, number> {
    return (this.data?.sessions ?? []).reduce((acc, x) => { acc[x.label] = x.value; return acc; }, {} as Record<string, number>);
  }

  get downloadsMap(): Record<string, number> {
    return (this.data?.downloads ?? []).reduce((acc, x) => { acc[x.label] = x.value; return acc; }, {} as Record<string, number>);
  }

  get totalSessions(): number {
    return this.data?.sessions.reduce((s, x) => s + x.value, 0) ?? 0;
  }

  get kpiSessions(): number {
    if (!this.selectedWeek || this.selectedWeek === 'all') return this.totalSessions;
    return this.sessionsMap[this.selectedWeek] ?? 0;
  }

  get kpiDownloads(): number {
    if (!this.selectedWeek || this.selectedWeek === 'all') return this.data?.totalDownloads ?? 0;
    return this.downloadsMap[this.selectedWeek] ?? 0;
  }

  get loginsMap(): Record<string, number> {
    return (this.data?.logins ?? []).reduce((acc, x) => { acc[x.label] = x.value; return acc; }, {} as Record<string, number>);
  }

  get signupsMap(): Record<string, number> {
    return (this.data?.signups ?? []).reduce((acc, x) => { acc[x.label] = x.value; return acc; }, {} as Record<string, number>);
  }

  get requestsMap(): Record<string, number> {
    return Object.entries(this.data?.eventSummaryPerWeek ?? {}).reduce((acc, [week, events]) => {
      const requests = events.find(event => event.eventName === 'book_request_success');
      if (requests) acc[week] = requests.count;
      return acc;
    }, {} as Record<string, number>);
  }

  get totalRequests(): number {
    return this.data?.eventSummary?.find(event => event.eventName === 'book_request_success')?.count ?? 0;
  }

  get kpiRequests(): number {
    if (!this.selectedWeek || this.selectedWeek === 'all') return this.totalRequests;
    return this.requestsMap[this.selectedWeek] ?? 0;
  }

  get kpiLogins(): number {
    if (!this.selectedWeek || this.selectedWeek === 'all') return this.data?.totalLogins ?? 0;
    return this.loginsMap[this.selectedWeek] ?? 0;
  }

  get kpiSignups(): number {
    if (!this.selectedWeek || this.selectedWeek === 'all') return this.data?.totalSignups ?? 0;
    return this.signupsMap[this.selectedWeek] ?? 0;
  }

  selectTab(tab: OverviewTab): void {
    this.activeTab = tab;
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, '', `${pathname}${search}#${tab}`);
  }

  kpiNote(valuesByWeek: Record<string, number>): string {
    if (!this.selectedWeek || this.selectedWeek === 'all') return 'últimas 12 semanas';
    const week = this.reportWeek(this.selectedWeek);
    const previousWeek = week && this.reportWeek(week.previousWeekKey);
    if (!week?.isComplete || !previousWeek?.isComplete) return this.weekOptionLabel(this.selectedWeek);

    const current = valuesByWeek[week.key];
    const previous = valuesByWeek[previousWeek.key];
    if (current === undefined || previous === undefined || previous === 0) return this.weekOptionLabel(this.selectedWeek);

    const change = ((current - previous) / previous) * 100;
    const prefix = change > 0 ? '+' : '';
    return `${prefix}${change.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}% vs semana anterior`;
  }

  get shelfSummaries(): (HomeShelfEntry & { impressions: number; clicks: number; ctr: number })[] {
    return this.homeShelfEntries.map(shelf => {
      const impressions = shelf.books.reduce((sum, book) => sum + book.impressions, 0);
      const clicks = shelf.books.reduce((sum, book) => sum + book.clicks, 0);
      return { ...shelf, impressions, clicks, ctr: impressions > 0 ? clicks / impressions : 0 };
    });
  }

  get selectedShelf(): HomeShelfEntry | undefined {
    const shelves = this.homeShelfEntries;
    return shelves.find(shelf => shelf.id === this.selectedShelfId) ?? shelves[0];
  }

  selectShelf(shelfId: string): void {
    this.selectedShelfId = shelfId;
    this.showAllShelfBooks = false;
  }

  visibleShelfBooks(shelf: HomeShelfEntry): PhysicalShelfBookMetric[] {
    const books = this.sortedPhysicalShelfBooks(shelf);
    return this.showAllShelfBooks ? books : books.slice(0, this.shelfPreviewSize);
  }

  get weekOptions(): string[] {
    return [...this.allLabels].reverse();
  }

  private reportWeek(key: string): ReportWeek | undefined {
    return this.data?.weekCalendar?.weeks.find(week => week.key === key);
  }

  weekOptionLabel(key: string): string {
    const week = this.reportWeek(key);
    if (!week) return key;

    const range = this.weekRange(key);
    if (key === this.data?.weekCalendar?.currentWeekKey) return `${range} · em andamento`;
    return week.isComplete ? range : `${range} · dados parciais`;
  }

  private weekRange(key: string): string {
    const week = this.reportWeek(key);
    if (!week) return key;

    // Format date-only values in UTC to avoid moving a property date in the viewer's timezone.
    const format = (date: string) => {
      const day = Number(date.slice(8, 10));
      const month = AnaliseVisaoGeralComponent.shortMonth.format(new Date(`${date}T00:00:00Z`)).replace(/\.$/, '');
      return `${day} ${month}`;
    };
    return `${format(week.startDate)} – ${format(week.endDate)}`;
  }

  private static readonly shortMonth = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });

  get currentTopViews(): BookMetric[] {
    if (!this.data) return [];
    if (!this.selectedWeek || this.selectedWeek === 'all') return this.data.topBooksByViews;
    return this.data.topBooksByViewsPerWeek[this.selectedWeek] ?? [];
  }

  get currentTopDownloads(): BookMetric[] {
    if (!this.data) return [];
    if (!this.selectedWeek || this.selectedWeek === 'all') return this.data.topBooksByDownloads;
    return this.data.topBooksByDownloadsPerWeek[this.selectedWeek] ?? [];
  }

  get currentPhysicalShelfBooks(): PhysicalShelfBookMetric[] {
    if (!this.data) return [];
    if (!this.selectedWeek || this.selectedWeek === 'all') return this.data.physicalShelfBooks ?? [];
    return this.data.physicalShelfBooksPerWeek?.[this.selectedWeek] ?? [];
  }

  get homeShelfEntries(): HomeShelfEntry[] {
    if (!this.data) return [];

    const booksByShelf = !this.selectedWeek || this.selectedWeek === 'all'
      ? this.data.homeShelfBooks ?? {}
      : this.data.homeShelfBooksPerWeek?.[this.selectedWeek] ?? {};

    return Object.entries(this.homeShelfLabels)
      .map(([id, label]) => ({ id, label, books: booksByShelf[id] ?? [] }))
      .filter(entry => entry.books.length > 0);
  }

  physicalShelfBookCtr(book: PhysicalShelfBookMetric): number {
    return book.impressions > 0 ? book.clicks / book.impressions : 0;
  }

  sortedPhysicalShelfBooks(shelf: HomeShelfEntry): PhysicalShelfBookMetric[] {
    const sort = this.physicalShelfSorts[shelf.id] ?? { column: 'impressions', direction: 'desc' };
    const multiplier = sort.direction === 'asc' ? 1 : -1;

    return [...shelf.books].sort((first, second) => {
      const firstValue = sort.column === 'ctr'
        ? this.physicalShelfBookCtr(first)
        : sort.column === 'position'
          ? first.position ?? Number.MAX_SAFE_INTEGER
          : first[sort.column];
      const secondValue = sort.column === 'ctr'
        ? this.physicalShelfBookCtr(second)
        : sort.column === 'position'
          ? second.position ?? Number.MAX_SAFE_INTEGER
          : second[sort.column];
      const comparison = typeof firstValue === 'string'
        ? firstValue.localeCompare(secondValue as string, 'pt-BR', { sensitivity: 'base' })
        : (firstValue as number) - (secondValue as number);

      return comparison === 0
        ? first.title.localeCompare(second.title, 'pt-BR', { sensitivity: 'base' })
        : comparison * multiplier;
    });
  }

  sortPhysicalShelf(shelfId: string, column: PhysicalShelfSortColumn): void {
    const current = this.physicalShelfSorts[shelfId];
    const defaultDirection: SortDirection = column === 'title' ? 'asc' : 'desc';

    this.physicalShelfSorts[shelfId] = current?.column === column
      ? { column, direction: current.direction === 'asc' ? 'desc' : 'asc' }
      : { column, direction: defaultDirection };
  }

  physicalShelfSortDirection(shelfId: string, column: PhysicalShelfSortColumn): SortDirection | null {
    const sort = this.physicalShelfSorts[shelfId] ?? { column: 'impressions', direction: 'desc' };
    return sort.column === column ? sort.direction : null;
  }

  private eventCount(name: string): number {
    return this.currentEventSummary.find(e => e.eventName === name)?.count ?? 0;
  }

  get funnelShare(): { open: number; shared: number; rate: string } {
    const open = this.eventCount('share_modal_open');
    const shared = this.eventCount('social_share');
    return { open, shared, rate: open > 0 ? ((shared / open) * 100).toFixed(0) + '%' : '—' };
  }

  get funnelRequest(): { open: number; success: number; rate: string } {
    const open = this.eventCount('book_request_modal_open');
    const success = this.eventCount('book_request_success');
    return { open, success, rate: open > 0 ? ((success / open) * 100).toFixed(0) + '%' : '—' };
  }

  get funnelVakinha(): { views: number; clicks: number; rate: string } {
    const views = this.eventCount('vakinha_banner_view');
    const clicks = this.eventCount('vakinha_cta_click');
    return { views, clicks, rate: views > 0 ? ((clicks / views) * 100).toFixed(0) + '%' : '—' };
  }

  get funnelPrelaunch(): { clicks: number; conversions: number; rate: string; startDate: string } {
    const funnel = this.data?.prelaunchInterestFunnel ?? {
      startDate: '2026-10-20',
      clicks: 0,
      conversions: 0
    };
    return {
      clicks: funnel.clicks,
      conversions: funnel.conversions,
      startDate: funnel.startDate,
      rate: funnel.clicks > 0 ? ((funnel.conversions / funnel.clicks) * 100).toFixed(0) + '%' : '—'
    };
  }

  bookTypeLabel(book: BookMetric): string {
    return book.type === 'Printed' ? 'Físico' : book.type === 'Eletronic' ? 'Digital' : '';
  }

  isPrelaunchBook(book: BookMetric): boolean {
    return book.isScheduled === true;
  }

  get currentEventSummary(): EventMetric[] {
    if (!this.data) return [];
    if (!this.selectedWeek || this.selectedWeek === 'all') return this.data.eventSummary ?? [];
    return this.data.eventSummaryPerWeek?.[this.selectedWeek] ?? [];
  }

  get searchAnalytics(): SearchAnalytics {
    return this.data?.searchAnalytics ?? {
      totalSearches: 0,
      users: 0,
      distinctTerms: 0,
      topTerms: [],
      devices: []
    };
  }

  get searchConsole(): SearchConsoleAnalytics {
    return this.data?.searchConsole ?? {
      available: false,
      startDate: '',
      endDate: '',
      current: { clicks: 0, impressions: 0, ctr: 0, position: 0 },
      previous: { clicks: 0, impressions: 0, ctr: 0, position: 0 },
      daily: [],
      opportunities: []
    };
  }

  metricChange(current: number, previous: number): string {
    if (previous === 0) return current === 0 ? 'sem variação' : 'novo no período';
    const change = ((current - previous) / previous) * 100;
    const prefix = change > 0 ? '+' : '';
    return `${prefix}${change.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}% vs período anterior`;
  }

  ctrChange(): string {
    const change = (this.searchConsole.current.ctr - this.searchConsole.previous.ctr) * 100;
    const prefix = change > 0 ? '+' : '';
    return `${prefix}${change.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} p.p. vs período anterior`;
  }

  positionChange(): string {
    const current = this.searchConsole.current.position;
    const previous = this.searchConsole.previous.position;
    if (previous === 0 || current === previous) return 'sem variação relevante';
    const difference = Math.abs(current - previous).toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return current < previous
      ? `${difference} posições acima`
      : `${difference} posições abaixo`;
  }

  formatIsoDate(value: string): string {
    if (!value) return '';
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }

  opportunityPageLabel(page: string): string {
    const path = page.replace(/^https?:\/\/[^/]+/i, '').replace(/\/$/, '');
    const slug = path.split('/').filter(Boolean).pop();
    if (!slug) return page;
    return decodeURIComponent(slug).replace(/-/g, ' ');
  }

  get searchesPerDay(): number {
    return this.searchAnalytics.totalSearches / 30;
  }

  get searchesPerUser(): number {
    return this.searchAnalytics.users > 0
      ? this.searchAnalytics.totalSearches / this.searchAnalytics.users
      : 0;
  }

  deviceShare(device: SearchDeviceMetric): number {
    return this.searchAnalytics.totalSearches > 0
      ? (device.count / this.searchAnalytics.totalSearches) * 100
      : 0;
  }

  shareOfDevice(name: string): number {
    const device = this.searchAnalytics.devices.find(item => item.device === name);
    return device ? this.deviceShare(device) : 0;
  }

  get baseUrl(): string {
    return 'https://sharebook.com.br';
  }

  onWeekChange(week: string) {
    this.selectedWeek = week === 'all' || this.weekOptions.includes(week) ? week : this.defaultWeek();
    this.updateCharts();
  }

  private buildCharts() {
    if (!this.chartSessionsRef?.nativeElement || !this.chartDownloadsRef?.nativeElement) return;

    const isoLabels = this.allLabels;
    const friendlyLabels = isoLabels.map(l => this.weekRange(l));
    const current = this.selectedWeek;

    const bgS = isoLabels.map(l => l === current ? this.ORANGE : this.BLUE);
    const bgD = isoLabels.map(l => l === current ? this.ORANGE_DL : this.BLUE_DL);
    const brS = isoLabels.map(l => l === current ? this.BORDER_OR : this.BORDER);

    const opts: any = {
      responsive: true,
      maintainAspectRatio: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { font: { size: 10 }, maxRotation: 45 }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { font: { size: 10 } }, grid: { color: '#f0f0f0' } }
      }
    };

    this.chartSessions = new Chart(this.chartSessionsRef.nativeElement, {
      type: 'bar',
      data: {
        labels: friendlyLabels,
        datasets: [{
          data: isoLabels.map(l => this.sessionsMap[l] ?? 0),
          backgroundColor: bgS,
          borderColor: brS,
          borderWidth: 1,
          borderRadius: 4
        }]
      },
      options: opts
    });

    this.chartDownloads = new Chart(this.chartDownloadsRef.nativeElement, {
      type: 'bar',
      data: {
        labels: friendlyLabels,
        datasets: [{
          data: isoLabels.map(l => this.downloadsMap[l] ?? 0),
          backgroundColor: bgD,
          borderColor: brS,
          borderWidth: 1,
          borderRadius: 4
        }]
      },
      options: opts
    });

    const makeWeeklyChart = (canvas: ElementRef<HTMLCanvasElement> | undefined, values: Record<string, number>, color: string): Chart | null => {
      if (!canvas?.nativeElement) return null;
      return new Chart(canvas.nativeElement, {
        type: 'bar',
        data: {
          labels: friendlyLabels,
          datasets: [{
            data: isoLabels.map(label => values[label] ?? 0),
            backgroundColor: isoLabels.map(label => label === current ? this.ORANGE_DL : color),
            borderColor: brS,
            borderWidth: 1,
            borderRadius: 4
          }]
        },
        options: opts
      });
    };
    this.chartLogins = makeWeeklyChart(this.chartLoginsRef, this.loginsMap, this.BLUE_DIM);
    this.chartSignups = makeWeeklyChart(this.chartSignupsRef, this.signupsMap, this.BLUE_DIM2);
    this.chartRequests = makeWeeklyChart(this.chartRequestsRef, this.requestsMap, this.ORANGE_DL);
  }

  private buildOrganicChart() {
    if (!this.chartOrganicRef?.nativeElement || this.searchConsole.daily.length === 0) return;

    const labels = this.searchConsole.daily.map(point => {
      const [, month, day] = point.date.split('-');
      return `${day}/${month}`;
    });

    this.chartOrganic = new Chart(this.chartOrganicRef.nativeElement, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Cliques',
            data: this.searchConsole.daily.map(point => point.clicks),
            borderColor: this.BORDER,
            backgroundColor: this.BLUE_DIM,
            borderWidth: 2,
            pointRadius: 2,
            tension: 0.25,
            yAxisID: 'clicks'
          },
          {
            label: 'Impressões',
            data: this.searchConsole.daily.map(point => point.impressions),
            borderColor: this.BORDER_OR,
            backgroundColor: this.ORANGE_DL,
            borderWidth: 2,
            pointRadius: 0,
            tension: 0.25,
            yAxisID: 'impressions'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 10, usePointStyle: true }
          }
        },
        scales: {
          x: { ticks: { maxTicksLimit: 7, font: { size: 10 } }, grid: { display: false } },
          clicks: {
            beginAtZero: true,
            position: 'left',
            ticks: { precision: 0, font: { size: 10 } },
            grid: { color: '#f0f0f0' }
          },
          impressions: {
            beginAtZero: true,
            position: 'right',
            ticks: { precision: 0, font: { size: 10 } },
            grid: { drawOnChartArea: false }
          }
        }
      }
    });
  }

  private updateCharts() {
    if (!this.chartSessions || !this.chartDownloads) return;
    const labels = this.allLabels;
    const current = this.selectedWeek;

    const bgS = labels.map(l => current === 'all' ? this.BLUE : (l === current ? this.ORANGE : this.BLUE_DIM));
    const bgD = labels.map(l => current === 'all' ? this.BLUE_DL : (l === current ? this.ORANGE_DL : this.BLUE_DIM2));
    const brS = labels.map(l => current === 'all' ? this.BORDER : (l === current ? this.BORDER_OR : this.BORDER));

    this.chartSessions.data.datasets[0].backgroundColor = bgS;
    this.chartSessions.data.datasets[0].borderColor = brS;
    this.chartSessions.update();

    this.chartDownloads.data.datasets[0].backgroundColor = bgD;
    this.chartDownloads.data.datasets[0].borderColor = brS;
    this.chartDownloads.update();
    [
      [this.chartLogins, this.BLUE_DIM],
      [this.chartSignups, this.BLUE_DIM2],
      [this.chartRequests, this.ORANGE_DL]
    ].forEach(([chart, color]: [Chart | null, string]) => {
      if (!chart) return;
      chart.data.datasets[0].backgroundColor = labels.map(label => current === 'all' ? color : (label === current ? this.ORANGE_DL : this.BLUE_DIM2));
      chart.data.datasets[0].borderColor = brS;
      chart.update();
    });
  }
}
