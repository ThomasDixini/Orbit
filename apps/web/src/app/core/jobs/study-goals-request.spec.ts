import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { Note } from '../routines/notes';
import { SkillDemand } from './skill-demand';
import { StudyGoals } from './study-goals';
import { StudyGoalsRequest } from './study-goals-request';

const DOCKER: SkillDemand = {
  key: 'docker',
  name: 'Docker',
  requiredIn: 1,
  desiredIn: 0,
  jobs: 1,
  share: 1,
  owned: false,
};

/** Answers when the test says so, and remembers the skills it was asked for. */
class FakeStudyGoals {
  readonly asked: (readonly SkillDemand[])[] = [];
  readonly answer = new Subject<readonly Note[]>();
  failure: Error | undefined;

  create(skills: readonly SkillDemand[]): Observable<readonly Note[]> {
    this.asked.push(skills);
    return this.failure === undefined ? this.answer : throwError(() => this.failure);
  }
}

class RecordingErrorHandler extends ErrorHandler {
  readonly handled: unknown[] = [];

  override handleError(error: unknown): void {
    this.handled.push(error);
  }
}

function setUp() {
  const goals = new FakeStudyGoals();
  const errors = new RecordingErrorHandler();
  TestBed.configureTestingModule({
    providers: [
      StudyGoalsRequest,
      { provide: StudyGoals, useValue: goals },
      { provide: ErrorHandler, useValue: errors },
    ],
  });
  return { request: TestBed.inject(StudyGoalsRequest), goals, errors };
}

describe('StudyGoalsRequest', () => {
  it('starts idle', () => {
    const { request } = setUp();

    expect(request.state()).toBe('idle');
  });

  it('is creating while the goals are saved', () => {
    const { request, goals } = setUp();

    request.create([DOCKER]);

    expect(request.state()).toBe('creating');
    expect(goals.asked).toEqual([[DOCKER]]);
  });

  it('is created once the goals were saved', () => {
    const { request, goals } = setUp();
    request.create([DOCKER]);

    goals.answer.next([]);

    expect(request.state()).toBe('created');
  });

  it('goes back to idle and reports the error when it fails', () => {
    const { request, goals, errors } = setUp();
    goals.failure = new Error('offline');

    request.create([DOCKER]);

    expect(request.state()).toBe('idle');
    expect(errors.handled).toEqual([goals.failure]);
  });

  it('can answer synchronously', () => {
    const { request, goals } = setUp();
    vi.spyOn(goals, 'create').mockReturnValue(of([]));

    request.create([]);

    expect(request.state()).toBe('created');
  });
});
