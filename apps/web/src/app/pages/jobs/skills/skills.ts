import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LoadFailed } from '../../../components/load-failed/load-failed';
import { PageHeading } from '../../../components/page-heading/page-heading';
import { countBySource, filterJobs } from '../../../core/jobs/job-filters';
import { JobSource } from '../../../core/jobs/jobs';
import { JobsStore } from '../../../core/jobs/jobs-store';
import { buildSkillsView, SkillsScope } from '../../../core/jobs/skills-view';
import { StudyGoalsRequest } from '../../../core/jobs/study-goals-request';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { CoverageTiles } from './coverage-tiles/coverage-tiles';
import { SkillPairs } from './skill-pairs/skill-pairs';
import { SkillOwnershipRequest, SkillRanking } from './skill-ranking/skill-ranking';
import { SkillsFilters } from './skills-filters/skills-filters';
import { StudyPriorities } from './study-priorities/study-priorities';

/**
 * What the market asks for: the skills of the jobs added up, the user's coverage of them, what to
 * study first and which skills go together. The user marks the skills they have here.
 */
@Component({
  selector: 'app-jobs-skills',
  imports: [
    TranslatePipe,
    PageHeading,
    LoadFailed,
    SkillsFilters,
    CoverageTiles,
    SkillRanking,
    StudyPriorities,
    SkillPairs,
  ],
  providers: [JobsStore, StudyGoalsRequest],
  templateUrl: './skills.html',
  styleUrl: './skills.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Skills {
  protected readonly store = inject(JobsStore);
  protected readonly goals = inject(StudyGoalsRequest);

  protected readonly scope = signal<SkillsScope>('all');
  protected readonly source = signal<JobSource | undefined>(undefined);

  protected readonly counts = computed(() => countBySource(this.store.jobs()));
  protected readonly visibleJobs = computed(() =>
    filterJobs(this.store.jobs(), {
      search: '',
      source: this.source(),
      onlyAdvanced: this.scope() === 'advanced',
    }),
  );
  protected readonly view = computed(() =>
    buildSkillsView(this.visibleJobs(), this.store.ownedSkillKeys()),
  );

  protected setSkillOwned(request: SkillOwnershipRequest): void {
    this.store.setSkillOwned(request.name, request.owned);
  }

  protected createStudyGoals(): void {
    this.goals.create(this.view().priorities.map((priority) => priority.skill));
  }
}
