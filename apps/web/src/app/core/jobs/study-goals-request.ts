import { ErrorHandler, Injectable, Signal, inject, signal } from '@angular/core';
import { SkillDemand } from './skill-demand';
import { StudyGoals } from './study-goals';

/** Where a study goals request stands: not asked, being created, or created in Routines. */
export type StudyGoalsState = 'idle' | 'creating' | 'created';

/**
 * One page's request to turn missing skills into study goals, with the state the page shows.
 * Provided by each page, not shared app-wide.
 */
@Injectable()
export class StudyGoalsRequest {
  private readonly studyGoals = inject(StudyGoals);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly current = signal<StudyGoalsState>('idle');

  readonly state: Signal<StudyGoalsState> = this.current.asReadonly();

  /**
   * Creates a study goal in Routines for each skill; a failure reaches the error handler.
   * @example request.create(view.priorities.map((priority) => priority.skill))
   */
  create(skills: readonly SkillDemand[]): void {
    this.current.set('creating');
    this.studyGoals.create(skills).subscribe({
      next: () => this.current.set('created'),
      error: (error: unknown) => {
        this.current.set('idle');
        this.errorHandler.handleError(error);
      },
    });
  }
}
