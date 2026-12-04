import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { take } from 'rxjs/operators';
import { CommonService } from '../../../../core/services/common.service';

/**
 * First standalone/Signals-backed feature in the new-product shell.
 * Shows whether operators have configured a Kubernetes-Pod-reachable report path.
 * It intentionally never displays API keys or the complete callback URL.
 */
@Component({
  selector: 'app-scanner-connectivity',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="scanner-status" aria-label="Scanner report ingestion connectivity">
      <div>
        <strong>Scanner report ingestion</strong>
        <span class="detail">Report endpoint used by in-cluster scanner jobs</span>
      </div>
      <div aria-live="polite" role="status">
        <span *ngIf="state() === 'loading'">Checking configuration…</span>
        <span *ngIf="state() === 'configured'" class="configured">Configured: {{ endpointHost() }}</span>
        <span *ngIf="state() === 'missing'" class="missing">Not configured — scanner report uploads may fail</span>
        <span *ngIf="state() === 'error'" class="missing">Unable to verify scanner configuration</span>
      </div>
    </section>
  `,
  styles: [`
    .scanner-status {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      padding: 16px var(--overview-inset);
      border-bottom: 1px solid var(--ms-outline);
      background: var(--ms-canvas);
      color: var(--ms-ink);
      font-size: 13px;
      overflow-wrap: anywhere;
    }
    .scanner-status strong { font-weight: 600; }
    .detail { display: block; margin-top: 4px; color: var(--ms-muted); }
    .configured, .missing { font-weight: 500; }
    .configured { color: #176354; }
    .missing { color: #963b28; }
    .configured::before, .missing::before {
      content: '';
      display: inline-block;
      width: 8px;
      height: 8px;
      margin-inline-end: 8px;
      border-radius: 50%;
      background: currentColor;
    }
  `]
})
export class ScannerConnectivityComponent implements OnInit {
  readonly state = signal<'loading' | 'configured' | 'missing' | 'error'>('loading');
  readonly endpointHost = signal('');

  constructor(private readonly commonService: CommonService) {}

  ngOnInit(): void {
    this.commonService.getBaseUrl().pipe(take(1)).subscribe({
      next: response => {
        const endpoint = (response.data as {reportIngestionUrl?: string | null})?.reportIngestionUrl;
        if (!endpoint) { this.state.set('missing'); return; }
        try {
          this.endpointHost.set(new URL(endpoint).host);
          this.state.set('configured');
        } catch {
          this.state.set('error');
        }
      },
      error: () => this.state.set('error')
    });
  }
}
