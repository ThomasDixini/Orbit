import { ComponentFixture, TestBed } from '@angular/core/testing';
import { countBySource } from '../../../../core/jobs/job-filters';
import { SAMPLE_JOBS } from '../../../../core/jobs/fake-jobs-gateway';
import { ApplicationsToolbar } from './applications-toolbar';

function render(): ComponentFixture<ApplicationsToolbar> {
  const fixture = TestBed.createComponent(ApplicationsToolbar);
  fixture.componentRef.setInput('counts', countBySource(SAMPLE_JOBS));
  fixture.componentRef.setInput('total', SAMPLE_JOBS.length);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<ApplicationsToolbar>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function chips(fixture: ComponentFixture<ApplicationsToolbar>): HTMLButtonElement[] {
  return [...root(fixture).querySelectorAll<HTMLButtonElement>('button')];
}

function chipLabels(fixture: ComponentFixture<ApplicationsToolbar>): string[] {
  return chips(fixture).map((chip) => chip.textContent!.replace(/\s+/g, ' ').trim());
}

function chipNamed(
  fixture: ComponentFixture<ApplicationsToolbar>,
  text: string,
): HTMLButtonElement {
  return chips(fixture).find((chip) => chip.textContent!.includes(text))!;
}

describe('ApplicationsToolbar', () => {
  it('offers All sites and one chip per source with jobs, each with its count', () => {
    const fixture = render();

    expect(chipLabels(fixture)).toEqual([
      'Board',
      'List',
      'All sites 3',
      'LinkedIn 1',
      'Gupy 1',
      'Indeed 1',
    ]);
  });

  it('starts on the board with every site selected', () => {
    const fixture = render();

    expect(chipNamed(fixture, 'Board').getAttribute('aria-pressed')).toBe('true');
    expect(chipNamed(fixture, 'List').getAttribute('aria-pressed')).toBe('false');
    expect(chipNamed(fixture, 'All sites').getAttribute('aria-pressed')).toBe('true');
  });

  it('switches to the list when List is clicked', () => {
    const fixture = render();

    chipNamed(fixture, 'List').click();
    fixture.detectChanges();

    expect(fixture.componentInstance.view()).toBe('list');
    expect(chipNamed(fixture, 'List').getAttribute('aria-pressed')).toBe('true');
  });

  it('selects a source and goes back to all sites', () => {
    const fixture = render();

    chipNamed(fixture, 'Gupy').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.source()).toBe('gupy');

    chipNamed(fixture, 'All sites').click();
    expect(fixture.componentInstance.source()).toBeUndefined();
  });

  it('writes what is typed in the search box', () => {
    const fixture = render();
    const box = root(fixture).querySelector<HTMLInputElement>('input[type="search"]')!;

    box.value = 'acme';
    box.dispatchEvent(new Event('input'));

    expect(fixture.componentInstance.search()).toBe('acme');
    expect(box.getAttribute('aria-label')).toBe('Search jobs');
  });
});
