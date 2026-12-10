import { Observable } from 'rxjs';
import { JobPosting } from './postings';

/** Port to the job postings seen on the market. */
export abstract class JobPostingsGateway {
  /** The postings first seen on or after the day (`yyyy-MM-dd`), most recently seen first. */
  abstract list(since: string): Observable<readonly JobPosting[]>;
}
