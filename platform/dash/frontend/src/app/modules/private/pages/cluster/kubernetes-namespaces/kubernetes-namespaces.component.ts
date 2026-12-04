import {AfterViewInit, ChangeDetectorRef, Component, DestroyRef, OnInit, ViewChild} from '@angular/core';
import {MatSort} from '@angular/material/sort';
import {Title} from '@angular/platform-browser';
import {ActivatedRoute, Router} from '@angular/router';
import {MatTableDataSource} from '@angular/material/table';
import {AlertService} from 'src/app/core/services/alert.service';
import {NamespaceService} from '../../../../../core/services/namespace.service';
import {INamespace} from '../../../../../core/entities/INamespace';
import {FormatDate} from '../../../../shared/format-date/format-date';
import {skip} from 'rxjs/operators';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {merge} from 'rxjs';
import { ClusterService } from '../../../../../core/services/cluster.service';
import {Breadcrumb} from '../../../../shared/components/breadcrumbs/breadcrumb.interface';


@Component({
  standalone: false,
  selector: 'app-kubernetes-namespaces',
  templateUrl: './kubernetes-namespaces.component.html',
  styleUrls: [
    './kubernetes-namespaces.component.scss',
    '../../../../../app.component.scss',
  ]
})
export class KubernetesNamespacesComponent implements OnInit, AfterViewInit {
  displayedColumns: string[] = ['name', 'pod', 'compliant'];
  dataSource: MatTableDataSource<INamespace>;
  clusterId: number;
  limit = this.getLimitFromLocalStorage() ? Number(this.getLimitFromLocalStorage()) : 10;
  page = 0;
  totalData = 0;
  loading = true;
  loadError = false;
  startTime: number;
  endTime: number;
  browserTitle: string;
  @ViewChild(MatSort, {static: true}) sort: MatSort;
  formatData = FormatDate.formatLastScannedDate;
  formatDate = FormatDate;

  breadcrumbs: Breadcrumb[] = [{
    place: 1,
    text: 'namespaces',
  }];

  constructor(
    private readonly changeDetector: ChangeDetectorRef,
    private readonly destroyRef: DestroyRef,
    private titleService: Title,
    private clusterService: ClusterService,
    private namespaceService: NamespaceService,
    private route: ActivatedRoute,
    private router: Router,
    private alertService: AlertService
  ) {}

  ngOnInit(): void {
    this.clusterId = Number(this.route.parent.parent.snapshot.paramMap.get('id'));
    this.getClusterById();
  }

  ngAfterViewInit() {
    // The date picker emits the initial date when it mounts.
    merge(this.route.queryParams.pipe(skip(1)), this.sort.sortChange)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.page = 0;
        this.getNamespaces();
      });
  }

  getClusterById() {
    this.clusterService.getClusterById(this.clusterId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(response => {
        this.browserTitle = response.data.name;
        this.titleService.setTitle(this.browserTitle + ' Namespaces');
      });
  }

  getNamespacesInfo(event: { isToday: boolean; startTime: number; endTime: number }) {
    this.page = 0;
    this.startTime = event.startTime;
    this.endTime = event.endTime;
    const count = event.isToday
      ? this.namespaceService.getCountOfCurrentNamespaces(this.clusterId)
      : this.namespaceService.getCountOfNamespaces(this.clusterId, this.formatData(this.startTime).split(' ')[0],
        this.formatData(this.endTime).split(' ')[0]);
    count.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.totalData = Number(response.data) || 0;
        this.changeDetector.markForCheck();
      },
      error: error => this.alertService.danger(error.error?.message || 'Unable to count namespaces'),
    });
    this.getNamespaces();
  }

  pageEvent(pageEvent: any) {
    this.limit = pageEvent.pageSize;
    this.page = pageEvent.pageIndex;
    this.setLimitToLocalStorage(this.limit);
    this.getNamespaces();
  }

  getNamespaces() {
    this.loading = true;
    this.loadError = false;
    const isToday = this.startTime === new Date().setHours(0, 0, 0, 0);
    const namespaces = isToday
      ? this.namespaceService.getAllK8sNamespaces(this.clusterId, this.limit, this.page, this.sort)
      : this.namespaceService.getAllNamespacesBySelectedDate(this.clusterId,
        this.formatData(this.startTime).split(' ')[0], this.formatData(this.endTime).split(' ')[0],
        this.limit, this.page, this.sort);
    namespaces.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.dataSource = new MatTableDataSource(response.data ?? []);
        this.dataSource.sort = this.sort;
        this.loading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.dataSource = new MatTableDataSource<INamespace>([]);
        this.loadError = true;
        this.loading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  getK8sDeployments(row: INamespace) {
    this.router.navigate(['/private', 'clusters', this.clusterId, 'kubernetes-namespaces', row?.name, 'deployments']);
  }

  setLimitToLocalStorage(limit: number) {
    localStorage.setItem('namespace_table_limit', String(limit));
  }
  getLimitFromLocalStorage(): string | null {
    return localStorage.getItem('namespace_table_limit');
  }

}
