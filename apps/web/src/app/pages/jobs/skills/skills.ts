import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { LoadFailed } from '../../../components/load-failed/load-failed';
import { PageHeading } from '../../../components/page-heading/page-heading';
import { countBySource, filterJobs } from '../../../core/jobs/job-filters';
import { JobSource, WithRequirements } from '../../../core/jobs/jobs';
import { JobsStore } from '../../../core/jobs/jobs-store';
import { DEFAULT_MARKET_PERIOD, MarketRegion, marketSample } from '../../../core/jobs/postings';
import { PostingsStore } from '../../../core/jobs/postings-store';
import { SkillsBasis, SkillsScope, buildSkillsView } from '../../../core/jobs/skills-view';
import { StudyGoalsRequest } from '../../../core/jobs/study-goals-request';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { CoverageTiles } from './coverage-tiles/coverage-tiles';
import { MarketFilters } from './market-filters/market-filters';
import { SkillPairs } from './skill-pairs/skill-pairs';
import { SkillOwnershipRequest, SkillRanking } from './skill-ranking/skill-ranking';
import { SkillsFilters } from './skills-filters/skills-filters';
import { StudyPriorities } from './study-priorities/study-priorities';

/** One option of the basis toggle. */
interface BasisOption {
  readonly value: SkillsBasis;
  readonly label: string;
}

const FUNNEL_DESCRIPTION =
  'The requirements of all the jobs you mapped, added up. Mark the skills you already have to see your coverage and what to study first.';
const MARKET_DESCRIPTION =
  'The requirements of the jobs the OpenBot scout saw on the market, each job counted once even when posted on two sites. Mark the skills you already have to see your coverage and what to study first.';

/**
 * What the market asks for: the skills of the jobs added up, the user's coverage of them, what to
 * study first and which skills go together. It adds up either the user's own jobs or every posting seen
 * on the market. The user marks the skills they have here.
 */
@Component({
  selector: 'app-jobs-skills',
  imports: [
    NgTemplateOutlet,
    TranslatePipe,
    PageHeading,
    LoadFailed,
    SkillsFilters,
    MarketFilters,
    CoverageTiles,
    SkillRanking,
    StudyPriorities,
    SkillPairs,
  ],
  providers: [JobsStore, PostingsStore, StudyGoalsRequest],
  templateUrl: './skills.html',
  styleUrl: './skills.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Skills {
  protected readonly store = inject(JobsStore);
  protected readonly market = inject(PostingsStore);
  protected readonly goals = inject(StudyGoalsRequest);

  protected readonly basisOptions: readonly BasisOption[] = [
    { value: 'funnel', label: 'My jobs' },
    { value: 'market', label: 'Market' },
  ];
  protected readonly basis = signal<SkillsBasis>('funnel');
  protected readonly scope = signal<SkillsScope>('all');
  protected readonly source = signal<JobSource | undefined>(undefined);
  protected readonly period = signal(DEFAULT_MARKET_PERIOD);
  protected readonly region = signal<MarketRegion>('all');

  protected readonly description = computed(() =>
    this.basis() === 'market' ? MARKET_DESCRIPTION : FUNNEL_DESCRIPTION,
  );
  protected readonly counts = computed(() => countBySource(this.store.jobs()));
  protected readonly visibleJobs = computed(() =>
    filterJobs(this.store.jobs(), {
      search: '',
      source: this.source(),
      onlyAdvanced: this.scope() === 'advanced',
    }),
  );
  protected readonly marketPostings = computed(() =>
    marketSample(this.market.postings(), this.region()),
  );
  protected readonly considered = computed<readonly WithRequirements[]>(() =>
    this.basis() === 'market' ? this.marketPostings() : this.visibleJobs(),
  );
  protected readonly view = computed(() =>
    buildSkillsView(this.considered(), this.store.ownedSkillKeys()),
  );

  constructor() {
    // The market is only fetched once the user looks at it, and again when the period changes.
    effect(() => {
      if (this.basis() === 'market') this.market.loadPeriod(this.period());
    });
  }

  protected setSkillOwned(request: SkillOwnershipRequest): void {
    this.store.setSkillOwned(request.name, request.owned);
  }

  protected createStudyGoals(): void {
    this.goals.create(this.view().priorities.map((priority) => priority.skill));
  }
}
