import { TestBed } from '@angular/core/testing';
import { SkillPair } from '../../../../core/jobs/skill-demand';
import { SkillPairs } from './skill-pairs';

const PAIRS: readonly SkillPair[] = [
  { first: 'C#', second: 'SQL', count: 3 },
  { first: 'Docker', second: 'Go', count: 1 },
];

function render(pairs: readonly SkillPair[] = PAIRS): HTMLElement {
  const fixture = TestBed.createComponent(SkillPairs);
  fixture.componentRef.setInput('pairs', pairs);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SkillPairs', () => {
  it('lists each pair with the jobs that ask for both', () => {
    const rows = [...render().querySelectorAll('.row')].map((row) =>
      row.textContent!.replace(/\s+/g, ' ').trim(),
    );

    expect(rows).toEqual(['C# + SQL 3 jobs', 'Docker + Go 1 job']);
  });

  it('keeps the count on the right of the row', () => {
    const element = render();

    expect(element.querySelector('.row .count')!.textContent!.trim()).toBe('3 jobs');
  });

  it('is hidden when there are no pairs', () => {
    expect(render([]).querySelector('section')).toBeNull();
  });
});
