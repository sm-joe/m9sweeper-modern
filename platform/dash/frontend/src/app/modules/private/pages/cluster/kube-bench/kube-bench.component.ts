import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import {MatDialog} from '@angular/material/dialog';
import {KubeBenchDialogComponent} from './kube-bench-dialog/kube-bench-dialog.component';
import {KubeBenchService} from '../../../../../core/services/kube-bench.service';
import {finalize, take, timeout} from 'rxjs/operators';
import {IKubeBenchLog, IKubeBenchReport} from '../../../../../core/entities/IKubeBenchReport';
import {ActivatedRoute} from '@angular/router';
import {DatePipe} from '@angular/common';
import {UserService} from '../../../../../core/services/user.service';
import {KubeBenchDeleteReportDialogComponent} from './kube-bench-delete-report-dialog/kube-bench-delete-report-dialog.component';

@Component({
  standalone: false,
  selector: 'app-kube-bench',
  templateUrl: './kube-bench.component.html',
  styleUrls: ['./kube-bench.component.scss']
})
export class KubeBenchComponent implements OnInit {

  subMenuTitle: string;
  displayedColumns = ['date', 'total pass', 'total fail', 'total warnings'];
  datasource: IKubeBenchReport[];
  lastRun: IKubeBenchLog;
  clusterId: number;
  benchmarkStatus: string;
  statusInvalid: boolean;
  ourAdvice: string;
  isSuperAdmin = false;
  firstRun = true;

  reportCount = 0;
  loadError = '';
  loadingReports = true;
  page = 0;
  limit = this.getLimitFromLocalStorage() ? Number (this.getLimitFromLocalStorage()) : 20;


  constructor(
    private readonly changeDetector: ChangeDetectorRef,
    private dialog: MatDialog,
    private kubeBenchService: KubeBenchService,
    private route: ActivatedRoute,
    private datePipe: DatePipe,
    private userService: UserService,
  ) { }

  ngOnInit(): void {
    this.route.parent.params.pipe(take(1)).subscribe(param => this.clusterId = param.id);
    this.subMenuTitle = 'kube-bench';
    this.getAllBenchReportsByCluster(this.clusterId);
  }

  openDialog() {
    this.dialog.open(KubeBenchDialogComponent, {
      maxWidth: '1000px',
      width: '100%',
      maxHeight: '80vh',
      closeOnNavigation: true,
      disableClose: false,
      data: {
        clusterId: this.clusterId
      }
    });
  }

  getUserAuthority() {
    return this.userService.getAuthorityList().pipe(take(1)).subscribe(authList => {
      for (const authLevel of authList.data) {
        if (authLevel.type === 'SUPER_ADMIN') {
          this.isSuperAdmin = true;
          this.displayedColumns.push('delete');
          break;
        }
      }
    });
  }

  pageEvent(pageEvent: any) {
    this.limit = pageEvent.pageSize;
    this.page = pageEvent.pageIndex;
    this.setLimitToLocalStorage(this.limit);
    this.getAllBenchReportsByCluster(this.clusterId, this.limit, this.page);

  }

  getAllBenchReportsByCluster(clusterId: number, limit?: number, page?: number) {
      this.loadError = '';
      this.loadingReports = true;
      return this.kubeBenchService.getAllBenchReportsByCluster(clusterId, limit ?? this.limit, page ?? this.page)
        .pipe(take(1), timeout(15000), finalize(() => {
          this.loadingReports = false;
          this.changeDetector.markForCheck();
        }))
        .subscribe(rtrn => {
          // The backend response interceptor wraps the report list under `data`.
          const payload = rtrn;
          if (!payload || !Array.isArray(payload.list)) {
            this.loadError = 'The kube-bench API returned an unexpected response; verify the deployed Dash image.';
            this.datasource = [];
            this.reportCount = 0;
            this.getOurAdvice(-1);
            return;
          }
          this.lastRun = payload.list[0]?.resultsJson;
          this.datasource = payload.list;
          this.getOurAdvice(payload.list[0]?.createdAt || -1);
          if (this.isSuperAdmin) {
            for (const row of this.datasource) {
              row.superAdmin = true;
            }
          }
          this.reportCount = payload.reportCount;
        }, e => {
          this.datasource = [];
          this.reportCount = 0;
          this.loadError = `Unable to load kube-bench reports for cluster ${clusterId} (HTTP ${e.status || 'network error'}). Check cluster access and the API response.`;
          if (e.status === 404) {
            this.ourAdvice = 'Run kube-bench to ensure your clusters meet CIS security standards!';
            this.benchmarkStatus = 'No Reports Found';
            this.statusInvalid = true;
          }
        });
  }

  unixToDate(input: number): string {
    return this.datePipe.transform(input, 'MM/dd/yyyy');
  }

  getOurAdvice(lastRunTime: number){
    if (lastRunTime === -1) {
      this.ourAdvice = 'Run kube-bench to ensure your clusters meet CIS security standards!';
      this.benchmarkStatus = 'No Reports Found';
      this.statusInvalid = true;
      return;
    }
    const dateNow = new Date().getTime();
    if (lastRunTime < dateNow - 30 * (86400000)){
      this.ourAdvice = 'It has been more than 30 days since your last security check. We recommend you run kube-bench again.';
      this.benchmarkStatus = 'Report Outdated';
      this.statusInvalid = true;
    } else {
      this.ourAdvice = 'You do not need to run kube-bench again.';
      this.benchmarkStatus = 'Report Valid';
      this.statusInvalid = false;
    }
  }

  deleteReport(id: number) {
    const deleteDialog = this.dialog.open(KubeBenchDeleteReportDialogComponent, {
      closeOnNavigation: true,
      disableClose: false,
    });
    deleteDialog.afterClosed().pipe(take(1)).subscribe(result => {
      if (result) {
        this.kubeBenchService.deleteKubeBenchReportById(id).pipe(take(1)).subscribe( () => {
          this.getAllBenchReportsByCluster(this.clusterId);
          });
      }
    });
  }

  setLimitToLocalStorage(limit: number) {
    localStorage.setItem('image_table_limit', String(limit));
  }
  getLimitFromLocalStorage(): string | null {
    return localStorage.getItem('image_table_limit');
  }

}
