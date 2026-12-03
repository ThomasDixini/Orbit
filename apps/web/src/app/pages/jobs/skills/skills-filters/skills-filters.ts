import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { SOURCE_LABELS } from '../../../../core/jobs/job-labels';
import { JobSource, SOURCES } from '../../../../core/jobs/jobs';
import { SkillsScope } from '../../../../core/jobs/skills-view';

/** One option of the scope toggle. */
interface ScopeOption {
  readonly value: SkillsScope;
  readonly label: string;
}

/**
 * Scope toggle and source chips of the Skills page. Presentational: the page owns the values,
 * which flow through two-way bindings.
 * @example <app-skills-filters [counts]="counts()" [(scope)]="scope" [(source)]="source" />
 */
@Component({
  selector: 'app-skills-filters',
  imports: [TranslatePipe],
  templateUrl: './skills-filters.html',
  styleUrl: './skills-filters.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkillsFilters {
  /** How many jobs each source has among all jobs; only sources with jobs get a chip. */
  readonly counts = input.required<Readonly<Record<JobSource, number>>>();
  readonly scope = model<SkillsScope>('all');
  /** The source being shown; undefined shows every site. */
  readonly source = model<JobSource | undefined>(undefined);

  protected readonly scopeOptions: readonly ScopeOption[] = [
    { value: 'all', label: 'All jobs' },
    { value: 'advanced', label: 'Only where I advanced' },
  ];
  protected readonly sourceLabels = SOURCE_LABELS;
  protected readonly sourcesWithJobs = computed(() =>
    SOURCES.filter((source) => this.counts()[source] > 0),
  );
}
