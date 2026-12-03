import { Observable } from 'rxjs';
import { JobApplication, JobDraft, JobStatus, OwnedSkill } from './jobs';

/** Port to the stored job applications and the skills the user owns. */
export abstract class JobsGateway {
  /** Every job, most recently updated first. */
  abstract list(): Observable<readonly JobApplication[]>;

  /** Creates the job, or edits the details of an existing one; answers the stored job. */
  abstract save(id: string, draft: JobDraft): Observable<JobApplication>;

  /** Records the job entering a status on a day; repeating the same move is harmless. */
  abstract move(id: string, status: JobStatus, on: string): Observable<JobApplication>;

  /** Takes back the latest status change; fails when only one change is left. */
  abstract undoMove(id: string): Observable<JobApplication>;

  /** Removes the job. */
  abstract delete(id: string): Observable<void>;

  /** The skills the user owns. */
  abstract listOwnedSkills(): Observable<readonly OwnedSkill[]>;

  /** Marks a skill as owned; answers the stored skill. */
  abstract addOwnedSkill(name: string): Observable<OwnedSkill>;

  /** Unmarks a skill, found by its key. */
  abstract removeOwnedSkill(name: string): Observable<void>;
}
