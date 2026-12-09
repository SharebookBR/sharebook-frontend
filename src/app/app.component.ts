import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ViewportScroller } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { PlatformService } from './core/services/platform/platform.service';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.css'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AppComponent implements OnInit {
  showBottomNav = true;
  constructor(
    private _router: Router,
    private _viewportScroller: ViewportScroller,
    private _platform: PlatformService
  ) {}

  ngOnInit() {
    this.setBottomNavVisibility(this._router.url);
    this._router.events
      .pipe(filter(event => event instanceof NavigationEnd))
      .subscribe((event) => {
        const url = (event as NavigationEnd).urlAfterRedirects;
        this.setBottomNavVisibility(url);
        setTimeout(() => {
          this._viewportScroller.scrollToPosition([0, 0]);
          this._platform.scrollToTop();
        }, 0);
      });
  }

  private setBottomNavVisibility(url: string): void {
    this.showBottomNav = !url.startsWith('/register') && !url.startsWith('/confirmar-email');
  }
}
