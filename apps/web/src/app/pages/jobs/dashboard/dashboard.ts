import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { LoadFailed } from '../../../components/load-failed/load-failed';
import { PageHeading } from '../../../components/page-heading/page-heading';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { countText } from '../../../core/jobs/count-text';
import { buildDashboardView, dayAndMonthLabel } from '../../../core/jobs/dashboard-view';
import { JobDraft } from '../../../core/jobs/jobs';
import { JobsStore } from '../../../core/jobs/jobs-store';
import { StudyGoalsRequest } from '../../../core/jobs/study-goals-request';
import { JobForm } from '../job-form/job-form';
import { FunnelCard } from './funnel-card/funnel-card';
import { MissingSkills } from './missing-skills/missing-skills';
import { OffersCard } from './offers-card/offers-card';
import { RecentMovesCard } from './recent-moves-card/recent-moves-card';
import { SkillsCard } from './skills-card/skills-card';
import { SourcesCard } from './sources-card/sources-card';
import { StatTiles } from './stat-tiles/stat-tiles';

/**
 * Job Search dashboard: the numbers of the whole search, the funnel, the skills the jobs ask for
 * and the latest moves. The New job form stays open until the API accepts the save.
 */
@Component({
  selector: 'app-jobs-dashboard',
  imports: [
    TranslatePipe,
    PageHeading,
    LoadFailed,
    JobForm,
    StatTiles,
    FunnelCard,
    SkillsCard,
    MissingSkills,
    SourcesCard,
    RecentMovesCard,
    OffersCard,
  ],
  providers: [JobsStore, StudyGoalsRequest],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard {
  protected readonly store = inject(JobsStore);
  protected readonly goals = inject(StudyGoalsRequest);
  private readonly locale = inject(LOCALE_ID);
  /** The saves accepted when a save was sent; the form closes once the count grows past it. */
  private readonly savesAtSend = signal<number | null>(null);

  protected readonly isFormOpen = signal(false);
  protected readonly view = computed(() =>
    buildDashboardView(this.store.jobs(), this.store.ownedSkillKeys()),
  );
  protected readonly description = computed(() => this.describeSearch());

  constructor() {
    effect(() => this.closeFormAfterSave());
  }

  protected openForm(): void {
    this.savesAtSend.set(null);
    this.isFormOpen.set(true);
  }

  protected closeForm(): void {
    this.savesAtSend.set(null);
    this.isFormOpen.set(false);
  }

  /**
   * Sends the form's job. The form stays open until the API accepts it.
   * @example this.saveJob({ id: null, draft })
   */
  protected saveJob(saved: { id: string | null; draft: JobDraft }): void {
    this.savesAtSend.set(this.store.savedCount());
    this.store.save(saved.draft, saved.id ?? undefined);
  }

  /** Creates a study goal in Routines for each missing skill shown; a failure reaches the notice. */
  protected createStudyGoals(): void {
    this.goals.create(this.view().missing);
  }

  private describeSearch(): string | undefined {
    const { mapped, since } = this.view().summary;
    if (!this.store.isLoaded() || mapped === 0) return undefined;
    const mappedText = countText(mapped, '1 job mapped', '{count} jobs mapped');
    if (since === undefined) return mappedText;
    return `Since ${dayAndMonthLabel(since, this.locale)} · ${mappedText}`;
  }

  private closeFormAfterSave(): void {
    const awaited = this.savesAtSend();
    if (awaited === null || this.store.savedCount() === awaited) return;
    untracked(() => this.closeForm());
  }
}
