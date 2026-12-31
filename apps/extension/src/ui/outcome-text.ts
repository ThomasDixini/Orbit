import { Outcome } from '../domain/outcome';
import { text } from './texts';

/**
 * How an application ended, in the words of the interface.
 * @example describe(skipped('newQuestions', ['Usa Go?'])) // 'pergunta nova · Usa Go?'
 */
export function describe(outcome: Outcome): string {
  if (outcome.kind !== 'skipped') return text(outcome.kind);
  return [text(outcome.reason), ...outcome.details].join(' · ');
}
