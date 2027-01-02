import { HttpClient } from '@angular/common/http';
import { NEVER, of } from 'rxjs';
import { AnaliseVisaoGeralComponent } from './analise-visao-geral.component';

describe('AnaliseVisaoGeralComponent', () => {
  let component: AnaliseVisaoGeralComponent;

  beforeEach(() => {
    component = new AnaliseVisaoGeralComponent({} as HttpClient);
  });

  it('formats period comparisons without implying a verdict', () => {
    expect(component.metricChange(1167, 981)).toBe('+19% vs período anterior');
    expect(component.metricChange(0, 0)).toBe('sem variação');
  });

  it('describes average position changes in search language', () => {
    component.data = {
      searchConsole: {
        available: true,
        startDate: '2026-07-27',
        endDate: '2026-08-23',
        current: { clicks: 1167, impressions: 24103, ctr: 0.0484, position: 9.11 },
        previous: { clicks: 981, impressions: 25785, ctr: 0.038, position: 5.04 },
        daily: [],
        opportunities: []
      }
    } as any;

    expect(component.ctrChange()).toBe('+1,04 p.p. vs período anterior');
    expect(component.positionChange()).toBe('4,07 posições abaixo');
  });

  it('turns a landing page URL into a short readable label', () => {
    expect(component.opportunityPageLabel(
      'https://www.sharebook.com.br/livros/a-volta-ao-mundo-em-80-dias'
    )).toBe('a volta ao mundo em 80 dias');
  });

  it('keeps the pre-launch funnel on its fixed measurement window', () => {
    component.data = {
      prelaunchInterestFunnel: { startDate: '2026-10-20', clicks: 8, conversions: 2 }
    } as any;

    expect(component.funnelPrelaunch).toEqual({
      startDate: '2026-10-20',
      clicks: 8,
      conversions: 2,
      rate: '25%'
    });
  });

  it('calculates the Vakinha banner click-through rate from its GA4 events', () => {
    component.data = {
      eventSummary: [
        { eventName: 'vakinha_banner_view', count: 80, users: 70 },
        { eventName: 'vakinha_cta_click', count: 12, users: 11 }
      ],
      eventSummaryPerWeek: {}
    } as any;

    expect(component.funnelVakinha).toEqual({ views: 80, clicks: 12, rate: '15%' });
  });

  it('calculates the physical shelf CTR from visible impressions and clicks', () => {
    expect(component.physicalShelfBookCtr({
      slug: 'livro-fisico',
      title: 'Livro físico',
      impressions: 40,
      clicks: 6,
    })).toBe(0.15);
  });

  it('sorts each home shelf by any metric and toggles the active direction', () => {
    const shelf = {
      id: 'physical',
      label: 'Livros físicos',
      books: [
        { slug: 'b', title: 'Beta', impressions: 100, clicks: 10 },
        { slug: 'a', title: 'Alfa', impressions: 200, clicks: 5 }
      ]
    };

    expect(component.sortedPhysicalShelfBooks(shelf).map(book => book.slug)).toEqual(['a', 'b']);

    component.sortPhysicalShelf(shelf.id, 'title');
    expect(component.sortedPhysicalShelfBooks(shelf).map(book => book.slug)).toEqual(['a', 'b']);

    component.sortPhysicalShelf(shelf.id, 'title');
    expect(component.sortedPhysicalShelfBooks(shelf).map(book => book.slug)).toEqual(['b', 'a']);

    component.sortPhysicalShelf(shelf.id, 'ctr');
    expect(component.sortedPhysicalShelfBooks(shelf).map(book => book.slug)).toEqual(['b', 'a']);
  });

  it('maps view-ranking catalog metadata to the canonical badges', () => {
    const scheduledPhysical = { type: 'Printed', isScheduled: true } as any;
    const digital = { type: 'Eletronic', isScheduled: false } as any;

    expect(component.bookTypeLabel(scheduledPhysical)).toBe('Físico');
    expect(component.isPrelaunchBook(scheduledPhysical)).toBeTrue();
    expect(component.bookTypeLabel(digital)).toBe('Digital');
    expect(component.isPrelaunchBook(digital)).toBeFalse();
  });

  it('opens the tab named in the URL and keeps the URL in step', () => {
    const original = window.location.pathname + window.location.search + window.location.hash;
    window.history.replaceState(null, '', '#busca');
    const http = { get: () => NEVER } as unknown as HttpClient;
    const page = new AnaliseVisaoGeralComponent(http);

    page.ngOnInit();
    expect(page.activeTab).toBe('busca');

    page.selectTab('livros');
    expect(window.location.hash).toBe('#livros');
    window.history.replaceState(null, '', original);
  });

  describe('weekly report', () => {
    const truncated = { key: '2026-W51', startDate: '2026-12-14', endDate: '2026-12-20', previousWeekKey: '2026-W50', isComplete: false };
    const dec = { key: '2026-W52', startDate: '2026-12-21', endDate: '2026-12-27', previousWeekKey: '2026-W51', isComplete: true };
    const newYear = { key: '2026-W53', startDate: '2026-12-28', endDate: '2027-01-03', previousWeekKey: '2026-W52', isComplete: false };
    const jan = { key: '2027-W01', startDate: '2027-01-04', endDate: '2027-01-10', previousWeekKey: '2026-W53', isComplete: false };
    const sessions = [
      { label: truncated.key, value: 10 }, { label: dec.key, value: 100 },
      { label: newYear.key, value: 120 }, { label: jan.key, value: 3 }
    ];
    const page = (data: object) => {
      const get = jasmine.createSpy('get').and.returnValue(of(data));
      const view = new AnaliseVisaoGeralComponent({ get } as unknown as HttpClient);
      view.ngOnInit();
      return { view, get };
    };

    it('uses the ISO year and date range from the API, even on January 4 in the browser', () => {
      jasmine.clock().install();
      try {
        jasmine.clock().mockDate(new Date('2027-01-04T02:59:59Z'));
        const { view, get } = page({
          sessions,
          weekCalendar: { currentWeekKey: newYear.key, weeks: [dec, newYear] }
        });
        expect(get).toHaveBeenCalledWith(jasmine.stringMatching(/analytics\/dashboard$/), { params: { isoWeeks: true } });
        expect(view.selectedWeek).toBe('2026-W53');
        expect(view.weekOptions).toContain(view.selectedWeek);
        expect(view.weekOptionLabel(view.selectedWeek)).toBe('28 dez – 3 jan · em andamento');
        expect(view.kpiNote(view.sessionsMap)).not.toContain('%');
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('keeps a valid fallback when a stale snapshot does not include the current week', () => {
      const { view } = page({
        sessions,
        weekCalendar: { currentWeekKey: jan.key, weeks: [dec, newYear] }
      });
      expect(view.selectedWeek).toBe(newYear.key);
      expect(view.weekOptionLabel(view.selectedWeek)).toBe('28 dez – 3 jan · dados parciais');
      expect(view.kpiNote(view.sessionsMap)).not.toContain('%');
      view.onWeekChange('2027-W00');
      expect(view.selectedWeek).toBe(newYear.key);
    });

    it('restores deltas only for two consecutive, covered weeks with reported values', () => {
      const { view } = page({
        sessions,
        weekCalendar: { currentWeekKey: jan.key, weeks: [truncated, dec, { ...newYear, isComplete: true }, jan] }
      });
      expect(view.selectedWeek).toBe(jan.key);
      expect(view.weekOptionLabel(jan.key)).toBe('4 jan – 10 jan · em andamento');
      view.onWeekChange(newYear.key);
      expect(view.kpiNote(view.sessionsMap)).toBe('+20% vs semana anterior');
      expect(view.kpiNote({ [dec.key]: 100 })).not.toContain('%'); // Missing current row is not a measured zero.
      expect(view.kpiNote({ [dec.key]: 100, [newYear.key]: 0 })).toBe('-100% vs semana anterior');
      view.onWeekChange(dec.key);
      expect(view.kpiNote(view.sessionsMap)).not.toContain('%'); // Previous week is truncated.
      view.onWeekChange(jan.key);
      expect(view.kpiNote(view.sessionsMap)).not.toContain('%');

      const { view: gapped } = page({
        sessions,
        weekCalendar: { currentWeekKey: jan.key, weeks: [{ ...truncated, isComplete: true }, { ...newYear, isComplete: true }, jan] }
      });
      gapped.onWeekChange(newYear.key);
      expect(gapped.kpiNote(gapped.sessionsMap)).not.toContain('%');
    });

    it('uses raw keys and the union of weekly maps against an older API without claiming completeness', () => {
      const { view } = page({
        sessions: [{ label: dec.key, value: 100 }],
        downloads: [{ label: dec.key, value: 1 }],
        topBooksByDownloadsPerWeek: { [newYear.key]: [] },
        eventSummaryPerWeek: { [newYear.key]: [] },
        homeShelfBooksPerWeek: { [jan.key]: {} }
      });
      expect(view.weekOptions).toEqual([jan.key, newYear.key, dec.key]);
      expect(view.selectedWeek).toBe(jan.key);
      expect(view.weekOptionLabel(jan.key)).toBe(jan.key);
      expect(view.kpiNote({ [newYear.key]: 100, [jan.key]: 10 })).toBe(jan.key);
      expect(page({ weekCalendar: { currentWeekKey: jan.key, weeks: [] } }).view.selectedWeek).toBe('all');
    });
  });

  it('counts successful book requests in the selected week and total period', () => {
    component.data = {
      eventSummary: [{ eventName: 'book_request_success', count: 9, users: 8 }],
      eventSummaryPerWeek: {
        '2026-W01': [{ eventName: 'book_request_success', count: 4, users: 4 }],
        '2026-W02': [{ eventName: 'book_request_success', count: 5, users: 4 }]
      }
    } as any;
    component.selectedWeek = '2026-W01';
    expect(component.kpiRequests).toBe(4);
    expect(component.requestsMap['2026-W02']).toBe(5);
    component.selectedWeek = 'all';
    expect(component.kpiRequests).toBe(9);
  });

  it('totals each home shelf for the comparison table', () => {
    component.data = {
      homeShelfBooks: {
        physical: [
          { slug: 'a', title: 'Alfa', impressions: 300, clicks: 30 },
          { slug: 'b', title: 'Beta', impressions: 100, clicks: 10 }
        ]
      }
    } as any;

    expect(component.shelfSummaries[0]).toEqual(jasmine.objectContaining({ impressions: 400, clicks: 40, ctr: 0.1 }));
    expect(component.selectedShelf?.id).toBe('physical');
  });
});
