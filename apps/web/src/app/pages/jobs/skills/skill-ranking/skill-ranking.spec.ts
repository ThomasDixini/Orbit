import { TestBed } from '@angular/core/testing';
import { SkillDemand } from '../../../../core/jobs/skill-demand';
import { SkillOwnershipRequest, SkillRanking } from './skill-ranking';

const CSHARP: SkillDemand = {
  key: 'c#',
  name: 'C#',
  requiredIn: 3,
  desiredIn: 1,
  jobs: 4,
  share: 1,
  owned: true,
};
const DOCKER: SkillDemand = {
  key: 'docker',
  name: 'Docker',
  requiredIn: 0,
  desiredIn: 2,
  jobs: 2,
  share: 0.5,
  owned: false,
};

function render(skills: readonly SkillDemand[] = [CSHARP, DOCKER]) {
  const fixture = TestBed.createComponent(SkillRanking);
  fixture.componentRef.setInput('skills', skills);
  const requests: SkillOwnershipRequest[] = [];
  fixture.componentInstance.ownedChanged.subscribe((request) => requests.push(request));
  fixture.detectChanges();
  return { element: fixture.nativeElement as HTMLElement, requests };
}

function cells(row: Element): string[] {
  return [...row.querySelectorAll('th, td')].map((cell) =>
    cell.textContent!.replace(/\s+/g, ' ').trim(),
  );
}

describe('SkillRanking', () => {
  it('has a table with the four headers', () => {
    const { element } = render();

    const headers = [...element.querySelectorAll('thead th')].map((th) => th.textContent!.trim());

    expect(headers).toEqual(['Skill', 'Jobs asking', '% of jobs', 'You have it?']);
  });

  it('lists each skill with its counts, share and ownership', () => {
    const { element } = render();

    const rows = [...element.querySelectorAll('tbody tr')].map(cells);

    expect(rows).toEqual([
      ['C#', '3 · 1 Required in 3 · desired in 1', '100%', 'I have it'],
      ['Docker', '0 · 2 Required in 0 · desired in 2', '50%', "I don't have it"],
    ]);
  });

  it('draws the bars relative to the most asked skill and hides them from readers', () => {
    const { element } = render();

    const widths = [...element.querySelectorAll<HTMLElement>('tbody tr:nth-child(2) .fill')].map(
      (fill) => fill.style.width,
    );

    expect(widths).toEqual(['0%', '50%']);
    expect(element.querySelector('.track')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('marks the pressed state of each toggle', () => {
    const { element } = render();

    const pressed = [...element.querySelectorAll('.toggle')].map((button) =>
      button.getAttribute('aria-pressed'),
    );

    expect(pressed).toEqual(['true', 'false']);
  });

  it('asks to mark a skill as owned and to drop one that is owned', () => {
    const { element, requests } = render();
    const buttons = element.querySelectorAll<HTMLButtonElement>('.toggle');

    buttons[1].click();
    buttons[0].click();

    expect(requests).toEqual([
      { name: 'Docker', owned: true },
      { name: 'C#', owned: false },
    ]);
  });

  it('names the levels in the legend', () => {
    const { element } = render();

    const legend = [...element.querySelectorAll('.legend li')].map((item) =>
      item.textContent!.trim(),
    );

    expect(legend).toEqual(['Required', 'Desired']);
  });
});
