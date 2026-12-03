import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ModuleFrame } from '../../../components/module-frame/module-frame';
import { JOBS_SECTIONS } from '../../../core/jobs/jobs-section';
import { APP_MODULES } from '../../../core/modules/module-catalog';
import { DataRefresh } from '../../../core/refresh/data-refresh';

/** Frame shared by every Job Search page: header with section tabs, routed page, module dock. */
@Component({
  selector: 'app-jobs-shell',
  imports: [RouterOutlet, ModuleFrame],
  template: `<app-module-frame [module]="jobsModule" [sections]="sections">
    <!-- A new generation opens the page afresh, so it reads its data again. -->
    @for (generation of [refresh.generation()]; track generation) {
      <router-outlet />
    }
  </app-module-frame>`,
  styles: ':host { display: block; }',
})
export class JobsShell {
  protected readonly refresh = inject(DataRefresh);
  protected readonly jobsModule = APP_MODULES[2];
  protected readonly sections = JOBS_SECTIONS;
}
