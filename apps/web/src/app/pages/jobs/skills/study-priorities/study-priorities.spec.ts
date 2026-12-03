import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { StudyPriority } from '../../../../core/jobs/skill-demand';
import { spacedText } from '../../dashboard/spaced-text.testing';
import { StudyPriorities } from './study-priorities';

const DOCKER: StudyPriority = {
  weight: 5,
  skill: {
    key: 'docker',
    name: 'Docker',
    requiredIn: 2,
    desiredIn: 1,
    jobs: 3,
    share: 0.5,
    owned: false,
  },
};
const GO: StudyPriority = {
  weight: 2,
  skill: { ...DOCKER.skill, key: 'go', name: 'Go', requiredIn: 1, desiredIn: 0, jobs: 1 },
};

interface RenderOptions {
  readonly priorities?: readonly StudyPriority[];
  readonly isCreating?: boolean;
  readonly isCreated?: boolean;
}

function render(options: RenderOptions = {}) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(StudyPriorities);
  fixture.componentRef.setInput('priorities', options.priorities ?? [DOCKER, GO]);
  fixture.componentRef.setInput('isCreating', options.isCreating ?? false);
  fixture.componentRef.setInput('isCreated', options.isCreated ?? false);
  const requests: true[] = [];
  fixture.componentInstance.turnedIntoGoals.subscribe(() => requests.push(true));
  fixture.detectChanges();
  return { element: fixture.nativeElement as HTMLElement, requests };
}

describe('StudyPriorities', () => {
  it('numbers the skills and says in how many jobs each is asked', () => {
    const { element } = render();

    const items = [...element.querySelectorAll('.item')].map((item) => spacedText(item));

    expect(items).toEqual(['1 Docker In 3 jobs · required in 2', '2 Go In 1 job · required in 1']);
  });

  it('is an ordered list', () => {
    const { element } = render();

    expect(element.querySelector('ol')).not.toBeNull();
  });

  it('asks to create the goals when the button is pressed', () => {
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

  it('says the user has every skill when nothing is missing', () => {
    const { element } = render({ priorities: [] });

    expect(element.textContent!.trim()).toBe('You have every skill the jobs ask for.');
    expect(element.querySelector('button')).toBeNull();
  });
});
