import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SAMPLE_JOBS } from '../../../../core/jobs/fake-jobs-gateway';
import { JobBoard, JobDrop } from './job-board';

const OWNED_KEYS: ReadonlySet<string> = new Set(['c#', 'sql']);

interface Rendered {
  fixture: ComponentFixture<JobBoard>;
  moves: JobDrop[];
  opened: string[];
}

function render(): Rendered {
  const fixture = TestBed.createComponent(JobBoard);
  fixture.componentRef.setInput('jobs', SAMPLE_JOBS);
  fixture.componentRef.setInput('ownedKeys', OWNED_KEYS);
  const moves: JobDrop[] = [];
  const opened: string[] = [];
  fixture.componentInstance.moved.subscribe((drop) => moves.push(drop));
  fixture.componentInstance.opened.subscribe((id) => opened.push(id));
  fixture.detectChanges();
  return { fixture, moves, opened };
}

function root(fixture: ComponentFixture<JobBoard>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function column(fixture: ComponentFixture<JobBoard>, label: string): HTMLElement {
  return root(fixture).querySelector<HTMLElement>(`section[aria-label="${label}"]`)!;
}

function cardOf(fixture: ComponentFixture<JobBoard>, title: string): HTMLElement {
  const cards = [...root(fixture).querySelectorAll<HTMLElement>('.card')];
  return cards.find((card) => card.textContent!.includes(title))!;
}

function drag(target: HTMLElement, type: string): void {
  target.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
}

function dropOn(fixture: ComponentFixture<JobBoard>, title: string, label: string): void {
  drag(cardOf(fixture, title), 'dragstart');
  drag(column(fixture, label), 'dragover');
  drag(column(fixture, label), 'drop');
  fixture.detectChanges();
}

describe('JobBoard', () => {
  it('shows one column per status in board order, with its count, empty ones included', () => {
    const { fixture } = render();

    const headings = [...root(fixture).querySelectorAll('h2')].map((heading) =>
      heading.textContent!.replace(/\s+/g, ' ').trim(),
    );

    expect(headings).toEqual([
      'Saved 1',
      'Submitted 1',
      'In review 0',
      'Interview 0',
      'Offer 1',
      'Rejected 0',
    ]);
  });

  it('places each job in the column of its status', () => {
    const { fixture } = render();

    expect(column(fixture, 'Offer').textContent).toContain('Full-stack developer');
    expect(column(fixture, 'Saved').textContent).toContain('Platform engineer');
  });

  it('counts the required skills the user owns on a card', () => {
    const { fixture } = render();

    expect(cardOf(fixture, 'Backend developer').textContent).toContain('You meet 2 of 2');
    expect(cardOf(fixture, 'Full-stack developer').textContent).toContain('You meet 0 of 1');
  });

  it('opens the job a card belongs to', () => {
    const { fixture, opened } = render();

    cardOf(fixture, 'Platform engineer').querySelector<HTMLButtonElement>('button.open')!.click();

    expect(opened).toEqual(['job-initech']);
  });

  it('moves a card dropped on another column', () => {
    const { fixture, moves } = render();

    dropOn(fixture, 'Platform engineer', 'In review');

    expect(moves).toEqual([{ id: 'job-initech', status: 'inReview' }]);
  });

  it('ignores a card dropped on its own column', () => {
    const { fixture, moves } = render();

    dropOn(fixture, 'Platform engineer', 'Saved');

    expect(moves).toEqual([]);
  });

  it('ignores a drop that no card started', () => {
    const { fixture, moves } = render();

    drag(column(fixture, 'Offer'), 'drop');

    expect(moves).toEqual([]);
  });

  it('forgets the dragged card once the drag ends', () => {
    const { fixture, moves } = render();
    drag(cardOf(fixture, 'Platform engineer'), 'dragstart');
    drag(cardOf(fixture, 'Platform engineer'), 'dragend');

    drag(column(fixture, 'Offer'), 'drop');

    expect(moves).toEqual([]);
  });

  it('highlights the column a card is dragged over', () => {
    const { fixture } = render();
    drag(cardOf(fixture, 'Platform engineer'), 'dragstart');

    drag(column(fixture, 'Interview'), 'dragover');
    fixture.detectChanges();

    expect(column(fixture, 'Interview').classList).toContain('is-over');
  });
});
