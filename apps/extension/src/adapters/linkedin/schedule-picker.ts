import { all, waitFor, writeValue } from '../page/dom';

const DATE_FIELD = '[data-testid="date-picker-input"]';
const TIME_FIELD = '[data-testid="time-picker-input"]';
const FIELD_WAIT_MS = 5000;

/**
 * Writes the moment in LinkedIn's "Agendar publicação" and confirms it. Answers false when the fields do not show
 * that very moment afterwards, so a post never waits for another day.
 */
export async function pickMoment(
  on: Date,
  dialog: () => HTMLElement | undefined,
): Promise<boolean> {
  const field = (selector: string) =>
    dialog()?.querySelector<HTMLInputElement>(selector) ?? undefined;
  const date = await waitFor(() => field(DATE_FIELD), FIELD_WAIT_MS);
  if (date === undefined) return false;
  const day = dateFor(date.placeholder, on);
  writeValue(date, day);
  if (!(await shows(() => sameNumbers(field(DATE_FIELD)?.value, day)))) return false;
  const time = field(TIME_FIELD);
  if (time === undefined) return false;
  writeValue(time, timeFor(time.value, on));
  const minutes = String(on.getHours() * 60 + on.getMinutes());
  if (!(await shows(() => field(TIME_FIELD)?.dataset['timePickerValue'] === minutes))) return false;
  all<HTMLButtonElement>(dialog() ?? document, 'button')
    .pop()
    ?.click();
  return true;
}

/**
 * The day in the order the field asks for, which follows the language of the site.
 * @example dateFor('dd/mm/aaaa', new Date(2027, 0, 5)) // '05/01/2027'
 */
export function dateFor(placeholder: string, on: Date): string {
  const [day, month] = [on.getDate(), on.getMonth() + 1].map((part) =>
    String(part).padStart(2, '0'),
  );
  const year = String(on.getFullYear());
  return placeholder.replace(/\p{L}+/gu, (part) => {
    if (/^d/i.test(part)) return day;
    return /^m/i.test(part) ? month : year;
  });
}

/**
 * The time on a 12 or 24 hour clock, as the field already shows one.
 * @example timeFor('7:45 PM', new Date(2027, 0, 5, 9, 7)) // '9:07 AM'
 */
export function timeFor(shown: string, on: Date): string {
  const minutes = String(on.getMinutes()).padStart(2, '0');
  if (!/[ap]\.?m/i.test(shown)) return `${String(on.getHours()).padStart(2, '0')}:${minutes}`;
  return `${on.getHours() % 12 || 12}:${minutes} ${on.getHours() < 12 ? 'AM' : 'PM'}`;
}

/** LinkedIn rewrites "05/01/2027" as "5/1/2027". */
function sameNumbers(shown: string | undefined, wanted: string): boolean {
  const numbers = (text: string) => (text.match(/\d+/g) ?? []).map(Number).join();
  return shown !== undefined && numbers(shown) === numbers(wanted);
}

async function shows(look: () => boolean): Promise<boolean> {
  return (await waitFor(() => look() || undefined, FIELD_WAIT_MS)) === true;
}
