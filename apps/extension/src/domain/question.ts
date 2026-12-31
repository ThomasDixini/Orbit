/**
 * How a question takes its answer: typed, picked from a list, several picked from a list, ticked, or picked from what a
 * search of the site finds.
 */
export type QuestionKind = 'text' | 'choice' | 'choices' | 'checkbox' | 'search';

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
  /** The part of the user's name a field takes, when the page says so and its label does not. */
  readonly namePart?: 'given' | 'family';
}
