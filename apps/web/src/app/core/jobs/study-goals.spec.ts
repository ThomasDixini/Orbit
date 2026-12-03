import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, throwError } from 'rxjs';
import { IdGenerator } from '../ids/id-generator';
import { SequentialIdGenerator } from '../ids/sequential-id-generator';
import { FakeNotesGateway, SAMPLE_NOTES } from '../routines/fake-notes-gateway';
import { Note } from '../routines/notes';
import { NotesGateway } from '../routines/notes-gateway';
import { SkillDemand } from './skill-demand';
import { StudyGoals } from './study-goals';

const DOCKER: SkillDemand = {
  key: 'docker',
  name: 'Docker',
  requiredIn: 2,
  desiredIn: 1,
  jobs: 3,
  share: 0.5,
  owned: false,
};
const KUBERNETES: SkillDemand = { ...DOCKER, key: 'kubernetes', name: 'Kubernetes', jobs: 1 };

/** Reads notes fine but refuses every save. */
class SaveRefusingNotesGateway extends FakeNotesGateway {
  static readonly REFUSAL = new Error('rejected');

  override save(): Observable<Note> {
    return throwError(() => SaveRefusingNotesGateway.REFUSAL);
  }
}

function setUp(
  locale = 'en-US',
  gateway: FakeNotesGateway = new FakeNotesGateway(),
): { studyGoals: StudyGoals; gateway: FakeNotesGateway } {
  TestBed.configureTestingModule({
    providers: [
      { provide: LOCALE_ID, useValue: locale },
      { provide: NotesGateway, useValue: gateway },
      { provide: IdGenerator, useClass: SequentialIdGenerator },
    ],
  });
  return { studyGoals: TestBed.inject(StudyGoals), gateway };
}

function openGoal(title: string): Note {
  return { ...SAMPLE_NOTES[0], id: `goal-${title}`, title, status: 'open' };
}

describe('StudyGoals', () => {
  it('creates one goal per skill with the jobs that ask for it', () => {
    const { studyGoals, gateway } = setUp();

    studyGoals.create([DOCKER, KUBERNETES]).subscribe();

    expect(gateway.saved).toEqual([
      {
        id: 'id-1',
        draft: { kind: 'goal', title: 'Study Docker', body: 'Asked by 3 of the jobs you mapped.' },
      },
      {
        id: 'id-2',
        draft: {
          kind: 'goal',
          title: 'Study Kubernetes',
          body: 'Asked by 1 of the jobs you mapped.',
        },
      },
    ]);
  });

  it('answers the notes it created', () => {
    const { studyGoals } = setUp();
    let created: readonly Note[] = [];

    studyGoals.create([DOCKER]).subscribe((notes) => (created = notes));

    expect(created.map((note) => note.title)).toEqual(['Study Docker']);
  });

  it('skips a skill that already has an open goal with the same title', () => {
    const { studyGoals, gateway } = setUp();
    gateway.notesToServe = [openGoal('Study Docker')];

    studyGoals.create([DOCKER, KUBERNETES]).subscribe();

    expect(gateway.saved.map((saved) => saved.draft.title)).toEqual(['Study Kubernetes']);
  });

  it('creates the goal again when the earlier one is done', () => {
    const { studyGoals, gateway } = setUp();
    gateway.notesToServe = [{ ...openGoal('Study Docker'), status: 'done' }];

    studyGoals.create([DOCKER]).subscribe();

    expect(gateway.saved).toHaveLength(1);
  });

  it('creates the goal when an open note of another kind has the title', () => {
    const { studyGoals, gateway } = setUp();
    gateway.notesToServe = [{ ...openGoal('Study Docker'), kind: 'idea' }];

    studyGoals.create([DOCKER]).subscribe();

    expect(gateway.saved).toHaveLength(1);
  });

  it('saves nothing when every goal exists', () => {
    const { studyGoals, gateway } = setUp();
    gateway.notesToServe = [openGoal('Study Docker')];
    let created: readonly Note[] | undefined;

    studyGoals.create([DOCKER]).subscribe((notes) => (created = notes));

    expect(created).toEqual([]);
    expect(gateway.saved).toEqual([]);
  });

  it('writes the title and body in Portuguese', () => {
    const { studyGoals, gateway } = setUp('pt-BR');

    studyGoals.create([DOCKER]).subscribe();

    expect(gateway.saved[0].draft).toEqual({
      kind: 'goal',
      title: 'Estudar Docker',
      body: 'Pedida em 3 das vagas que você mapeou.',
    });
  });

  it('skips a goal already open under its Portuguese title', () => {
    const { studyGoals, gateway } = setUp('pt-BR');
    gateway.notesToServe = [openGoal('Estudar Docker')];

    studyGoals.create([DOCKER]).subscribe();

    expect(gateway.saved).toEqual([]);
  });

  it('fails when the notes cannot be read', () => {
    const { studyGoals, gateway } = setUp();
    gateway.failure = new Error('offline');
    let failure: unknown;

    studyGoals.create([DOCKER]).subscribe({ error: (error: unknown) => (failure = error) });

    expect(failure).toBe(gateway.failure);
  });

  it('fails when a goal cannot be saved', () => {
    const { studyGoals } = setUp('en-US', new SaveRefusingNotesGateway());
    let failure: unknown;

    studyGoals.create([DOCKER]).subscribe({ error: (error: unknown) => (failure = error) });

    expect(failure).toBe(SaveRefusingNotesGateway.REFUSAL);
  });
});
