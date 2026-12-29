/** How a question takes its answer: typed, picked from a list, or ticked. */
export type QuestionKind = 'text' | 'choice' | 'checkbox';

/** One question of an application form, as the candidate reads it. */
export interface Question {
  /** Finds the field again on the open page. */
  readonly id: string;
  readonly label: string;
  readonly kind: QuestionKind;
  readonly required: boolean;
  /** The options of a choice; empty for the other kinds. */
  readonly options: readonly string[];
  /** What the site already filled in; empty when nothing. */
  readonly current: string;
}
