import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RecentMove } from '../../../../core/jobs/recent-moves';
import { RecentMovesCard } from './recent-moves-card';

const MOVES: readonly RecentMove[] = [
  {
    jobId: 'a',
    title: 'Backend developer',
    company: 'acme',
    source: 'referral',
    status: 'interview',
    on: '2026-11-04',
  },
  {
    jobId: 'b',
    title: 'Platform engineer',
    company: 'Initech',
    source: 'gupy',
    status: 'saved',
    on: '2026-11-01',
  },
];

function render(locale = 'en-US'): HTMLElement {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: LOCALE_ID, useValue: locale }],
  });
  const fixture = TestBed.createComponent(RecentMovesCard);
  fixture.componentRef.setInput('moves', MOVES);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

function texts(element: HTMLElement, selector: string): string[] {
  return [...element.querySelectorAll(selector)].map((node) => node.textContent!.trim());
}

describe('RecentMovesCard', () => {
  it('links to all the applications', () => {
    const element = render();

    const link = element.querySelector<HTMLAnchorElement>('a.see-all')!;

    expect(link.textContent?.trim()).toBe('See all');
    expect(link.getAttribute('href')).toBe('/jobs/applications');
  });

  it('shows the initial of each company in the avatar', () => {
    const element = render();

    expect(texts(element, '.avatar')).toEqual(['A', 'I']);
  });

  it('shows the job title and the company, site and day', () => {
    const element = render();

    expect(texts(element, '.title')).toEqual(['Backend developer', 'Platform engineer']);
    expect(texts(element, '.detail')).toEqual([
      'acme · Referral · Nov 4',
      'Initech · Gupy · Nov 1',
    ]);
  });

  it('shows the status of each move as a tag', () => {
    const element = render();

    expect(texts(element, '.ui-tag')).toEqual(['Interview', 'Saved']);
  });

  it('writes the site and the day in Portuguese', () => {
    const element = render('pt-BR');

    expect(texts(element, '.detail')[0]).toBe('acme · Indicação · 4 de nov.');
    expect(texts(element, '.ui-tag')).toEqual(['Entrevista', 'Salva']);
  });
});
