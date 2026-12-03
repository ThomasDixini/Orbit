import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SkillDemand } from '../../../../core/jobs/skill-demand';
import { MissingSkills } from './missing-skills';

const DOCKER: SkillDemand = {
  key: 'docker',
  name: 'Docker',
  requiredIn: 2,
  desiredIn: 1,
  jobs: 3,
  share: 0.5,
  owned: false,
};
const GO: SkillDemand = { ...DOCKER, key: 'go', name: 'Go', jobs: 2 };

interface RenderOptions {
  readonly skills?: readonly SkillDemand[];
  readonly isCreating?: boolean;
  readonly isCreated?: boolean;
}

function render(options: RenderOptions = {}) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(MissingSkills);
  fixture.componentRef.setInput('skills', options.skills ?? [DOCKER, GO]);
  fixture.componentRef.setInput('isCreating', options.isCreating ?? false);
  fixture.componentRef.setInput('isCreated', options.isCreated ?? false);
  const requests: true[] = [];
  fixture.componentInstance.turnedIntoGoals.subscribe(() => requests.push(true));
  fixture.detectChanges();
  return { element: fixture.nativeElement as HTMLElement, requests };
}

describe('MissingSkills', () => {
  it('lists each skill with the jobs that ask for it', () => {
    const { element } = render();

    const chips = [...element.querySelectorAll('.chip')].map((chip) => chip.textContent!.trim());

    expect(chips).toEqual(['Docker · 3 jobs', 'Go · 2 jobs']);
  });

  it('asks to turn the skills into goals when the button is pressed', () => {
    const { element, requests } = render();

    element.querySelector<HTMLButtonElement>('button')!.click();

    expect(requests).toHaveLength(1);
  });

  it('disables the button while the goals are created', () => {
    const { element } = render({ isCreating: true });

    expect(element.querySelector<HTMLButtonElement>('button')!.disabled).toBe(true);
  });

  it('has no notice before the goals exist', () => {
    const { element } = render();

    expect(element.querySelector('.notice')).toBeNull();
  });

  it('links to the notes once the goals were created', () => {
    const { element } = render({ isCreated: true });

    const link = element.querySelector<HTMLAnchorElement>('.notice a')!;

    expect(link.textContent?.trim()).toBe('Study goals created in Routines → Notes.');
    expect(link.getAttribute('href')).toBe('/routines/notes');
  });

  it('shows nothing when no skill is missing', () => {
    const { element } = render({ skills: [] });

    expect(element.querySelector('section')).toBeNull();
  });
});
