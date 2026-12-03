import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of, switchMap } from 'rxjs';
import { Translator } from '../i18n/translator';
import { IdGenerator } from '../ids/id-generator';
import { Note, NoteDraft } from '../routines/notes';
import { NotesGateway } from '../routines/notes-gateway';
import { SkillDemand } from './skill-demand';

/**
 * Turns skills the user is missing into study goals in the Routines notes. The goal text follows the
 * language in use, so a goal is skipped when an open one with the same title already exists.
 */
@Injectable({ providedIn: 'root' })
export class StudyGoals {
  private readonly gateway = inject(NotesGateway);
  private readonly ids = inject(IdGenerator);
  private readonly translator = inject(Translator);

  /**
   * Creates one open goal note per skill, except for skills that already have one. Answers the
   * notes it created; fails when the notes cannot be read or saved.
   * @example studyGoals.create(missingSkills(jobs, owned)).subscribe((created) => created.length)
   */
  create(skills: readonly SkillDemand[]): Observable<readonly Note[]> {
    return this.gateway
      .list()
      .pipe(switchMap((notes) => this.saveAll(this.draftsWithoutOpenGoal(skills, notes))));
  }

  private draftsWithoutOpenGoal(
    skills: readonly SkillDemand[],
    notes: readonly Note[],
  ): readonly NoteDraft[] {
    const openTitles = new Set(
      notes.filter((note) => note.kind === 'goal' && note.status === 'open').map((n) => n.title),
    );
    return skills
      .map((skill) => this.draftOf(skill))
      .filter((draft) => !openTitles.has(draft.title));
  }

  private draftOf(skill: SkillDemand): NoteDraft {
    return {
      kind: 'goal',
      title: this.translator.translate('Study {skill}', { skill: skill.name }),
      body: this.translator.translate('Asked by {count} of the jobs you mapped.', {
        count: skill.jobs,
      }),
    };
  }

  private saveAll(drafts: readonly NoteDraft[]): Observable<readonly Note[]> {
    if (drafts.length === 0) return of([]);
    return forkJoin(drafts.map((draft) => this.gateway.save(this.ids.next(), draft)));
  }
}
