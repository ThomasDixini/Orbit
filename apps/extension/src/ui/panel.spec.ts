import { beforeEach, describe, expect, it } from 'vitest';
import { skipped } from '../domain/outcome';
import { FakeChrome } from '../testing/fake-chrome';
import { jobCard, PRESET } from '../testing/fakes';
import { Panel } from './panel';

let done: string[];
let panel: Panel;
const root = () => document.querySelector('#orbit-panel')!.shadowRoot!;
const part = (id: string) => root().getElementById(id)!;

beforeEach(() => {
  FakeChrome.install();
  document.body.replaceChildren();
  done = [];
  panel = new Panel({
    start: (presetId) => done.push(`start ${presetId}`),
    stop: () => done.push('stop'),
    openOptions: () => done.push('options'),
  });
});

describe('Panel', () => {
  it('starts with the chosen preset, stops and opens the presets', () => {
    panel.offer([PRESET]);

    ['start', 'stop', 'options'].forEach((id) => part(id).click());

    expect(done).toEqual(['start dotnet', 'stop', 'options']);
  });

  it('does not start without a preset', () => {
    panel.offer([]);

    expect((part('start') as HTMLButtonElement).disabled).toBe(true);
    expect(part('status').textContent).toBe('noPresets');
  });

  it('swaps start for stop during a run', () => {
    panel.running(true);

    expect([part('start').hidden, part('stop').hidden]).toEqual([true, false]);
  });

  it.each([
    ['send', true],
    ['skip', false],
  ])('answers the review with the %s button', async (id, expected) => {
    const answer = panel.askToSend(jobCard('1'));

    part(id).click();

    expect(await answer).toBe(expected);
    expect(part('review').hidden).toBe(true);
  });

  it('moves into the open window and back, since a modal blocks every click outside it', () => {
    const form = document.createElement('dialog');
    form.setAttribute('open', '');
    document.body.append(form);

    panel.show(true);
    expect(form.querySelector('#orbit-panel')).not.toBeNull();
    form.remove();
    panel.show(true);

    expect(document.body.querySelector(':scope > #orbit-panel')).not.toBeNull();
  });

  it('lists the last five jobs, the newest first', () => {
    for (let count = 0; count < 6; count += 1) {
      panel.list({ job: jobCard('1'), outcome: { kind: 'sent' }, on: '' });
    }
    panel.list({ job: jobCard('2'), outcome: skipped('newQuestions', ['Usa Go?']), on: '' });

    const lines = [...part('log').children].map((line) => line.textContent);
    expect([lines.length, lines[0]]).toEqual([5, 'Acme: newQuestions · Usa Go?']);
  });

  it('sums up the run and hides away from the job search', () => {
    panel.finish({ sent: 3, skipped: 1, stoppedBy: 'listEnded' });
    panel.show(false);

    expect(part('status').textContent).toBe('listEnded summary 3 1');
    expect(document.querySelector<HTMLElement>('#orbit-panel')!.hidden).toBe(true);
  });
});
