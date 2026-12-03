import { TestBed } from '@angular/core/testing';
import { JobSource } from '../../../../core/jobs/jobs';
import { SkillsScope } from '../../../../core/jobs/skills-view';
import { SkillsFilters } from './skills-filters';

const COUNTS: Readonly<Record<JobSource, number>> = {
  linkedIn: 2,
  gupy: 0,
  indeed: 1,
  glassdoor: 0,
  referral: 0,
  companySite: 0,
  other: 0,
};

function render() {
  const fixture = TestBed.createComponent(SkillsFilters);
  fixture.componentRef.setInput('counts', COUNTS);
  fixture.detectChanges();
  return { fixture, element: fixture.nativeElement as HTMLElement };
}

function labels(element: HTMLElement): string[] {
  return [...element.querySelectorAll('button')].map((button) => button.textContent!.trim());
}

function pressed(element: HTMLElement): string[] {
  return [...element.querySelectorAll('button[aria-pressed="true"]')].map((button) =>
    button.textContent!.trim(),
  );
}

function press(element: HTMLElement, label: string): void {
  [...element.querySelectorAll('button')]
    .find((button) => button.textContent!.trim() === label)!
    .click();
  TestBed.tick();
}

describe('SkillsFilters', () => {
  it('offers the scopes and a chip per site that has jobs, without counts', () => {
    const { element } = render();

    expect(labels(element)).toEqual([
      'All jobs',
      'Only where I advanced',
      'All sites',
      'LinkedIn',
      'Indeed',
    ]);
  });

  it('starts with every job and every site pressed', () => {
    const { element } = render();

    expect(pressed(element)).toEqual(['All jobs', 'All sites']);
  });

  it('changes the scope', () => {
    const { fixture, element } = render();
    const scopes: SkillsScope[] = [];
    fixture.componentInstance.scope.subscribe((scope) => scopes.push(scope));

    press(element, 'Only where I advanced');

    expect(scopes).toEqual(['advanced']);
    expect(pressed(element)).toEqual(['Only where I advanced', 'All sites']);
  });

  it('changes the site and goes back to all sites', () => {
    const { fixture, element } = render();

    press(element, 'Indeed');
    expect(fixture.componentInstance.source()).toBe('indeed');
    expect(pressed(element)).toEqual(['All jobs', 'Indeed']);

    press(element, 'All sites');
    expect(fixture.componentInstance.source()).toBeUndefined();
  });
});
