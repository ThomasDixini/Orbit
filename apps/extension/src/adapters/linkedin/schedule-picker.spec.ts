import { afterEach, describe, expect, it, vi } from 'vitest';
import { dateFor, pickMoment, timeFor } from './schedule-picker';

const ON = new Date(2027, 0, 5, 9, 7);

describe('dateFor', () => {
  it.each([
    ['dd/mm/aaaa', '05/01/2027'],
    ['mm/dd/yyyy', '01/05/2027'],
    ['yyyy-mm-dd', '2027-01-05'],
  ])('follows the order of %s', (placeholder, expected) => {
    expect(dateFor(placeholder, ON)).toBe(expected);
  });
});

describe('timeFor', () => {
  it.each([
    ['19:45', ON, '09:07'],
    ['7:45 PM', ON, '9:07 AM'],
    ['7:45 AM', new Date(2027, 0, 5, 0, 30), '12:30 AM'],
    ['7:45 AM', new Date(2027, 0, 5, 12, 0), '12:00 PM'],
  ])('writes like %s', (shown, on, expected) => {
    expect(timeFor(shown, on)).toBe(expected);
  });
});

describe('pickMoment', () => {
  afterEach(() => vi.useRealTimers());

  it('does not confirm when the field took another time', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = `<dialog open>
      <input data-testid="date-picker-input" placeholder="dd/mm/aaaa">
      <input data-testid="time-picker-input" data-time-picker-value="1185" value="19:45">
      <button>Confirmar</button></dialog>`;
    const confirmed = vi.fn();
    document.querySelector('button')!.addEventListener('click', confirmed);

    const picked = pickMoment(ON, () => document.querySelector('dialog') ?? undefined);
    await vi.advanceTimersByTimeAsync(6000);

    expect(await picked).toBe(false);
    expect(confirmed).not.toHaveBeenCalled();
  });

  it('gives up when the picker does not open', async () => {
    vi.useFakeTimers();

    const picked = pickMoment(ON, () => undefined);
    await vi.advanceTimersByTimeAsync(6000);

    expect(await picked).toBe(false);
  });
});
