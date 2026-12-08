import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

@Component({
  selector: 'app-account-journey',
  templateUrl: './account-journey.component.html',
  styleUrls: ['./account-journey.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class AccountJourneyComponent {
  @Input() currentStep: 1 | 2 | 3 = 1;

  isComplete(step: number): boolean {
    return step < this.currentStep;
  }

  isActive(step: number): boolean {
    return step === this.currentStep;
  }
}
