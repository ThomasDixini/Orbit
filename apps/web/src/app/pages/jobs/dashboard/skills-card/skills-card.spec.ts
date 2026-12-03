import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SkillBar } from '../../../../core/jobs/dashboard-view';
import { SkillsCard } from './skills-card';

const SKILLS: readonly SkillBar[] = [
  { key: 'c#', name: 'C#', percent: 80, owned: true },
  { key: 'docker', name: 'Docker', percent: 40, owned: false },
];

function render(skills: readonly SkillBar[] = SKILLS): HTMLElement {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(SkillsCard);
  fixture.componentRef.setInput('skills', skills);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SkillsCard', () => {
  it('links to the full analysis', () => {
    const element = render();

    const link = element.querySelector<HTMLAnchorElement>('a.see-all')!;

    expect(link.textContent?.trim()).toBe('Full analysis');
    expect(link.getAttribute('href')).toBe('/jobs/skills');
  });

  it('shows each skill with the share of jobs asking for it', () => {
    const element = render();

    const rows = [...element.querySelectorAll('.skill-text .ui-tabular')].map((share) =>
      share.textContent!.trim(),
    );

    expect(rows).toEqual(['80%', '40%']);
  });

  it('styles the skills the user has differently from the missing ones', () => {
    const element = render();

    const classes = [...element.querySelectorAll('.skill')].map((skill) => skill.className);

    expect(classes).toEqual(['skill owned', 'skill missing']);
  });

  it('tells screen readers whether the skill is owned', () => {
    const element = render();

    const hints = [...element.querySelectorAll('.skill .ui-visually-hidden')].map((hint) =>
      hint.textContent!.trim(),
    );

    expect(hints).toEqual(['(You have)', '(Not yet)']);
  });

  it('sizes each bar by its share', () => {
    const element = render();

    const widths = [...element.querySelectorAll<HTMLElement>('.fill')].map(
      (fill) => fill.style.width,
    );

    expect(widths).toEqual(['80%', '40%']);
  });

  it('explains the chart in a legend', () => {
    const element = render();

    const legend = [...element.querySelectorAll('.legend li')].map((item) =>
      item.textContent!.trim(),
    );

    expect(legend).toEqual(['% of jobs asking for the skill', 'You have', 'Not yet']);
  });
});
