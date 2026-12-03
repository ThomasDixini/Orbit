import { TestBed } from '@angular/core/testing';
import { SkillCoverage, StudyPriority } from '../../../../core/jobs/skill-demand';
import { CoverageTiles } from './coverage-tiles';

const COVERAGE: SkillCoverage = {
  average: 0.756,
  fullyMet: 1,
  considered: 4,
  distinctSkills: 6,
  ownedDistinct: 2,
};
const GAP: StudyPriority = {
  weight: 5,
  skill: {
    key: 'docker',
    name: 'Docker',
    requiredIn: 2,
    desiredIn: 1,
    jobs: 3,
    share: 0.75,
    owned: false,
  },
};

function render(coverage: SkillCoverage = COVERAGE, biggestGap?: StudyPriority) {
  const fixture = TestBed.createComponent(CoverageTiles);
  fixture.componentRef.setInput('coverage', coverage);
  fixture.componentRef.setInput('biggestGap', biggestGap);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

function tileTexts(element: HTMLElement): string[][] {
  return [...element.querySelectorAll('.tile')].map((tile) =>
    [...tile.querySelectorAll('p')].map((line) => line.textContent!.replace(/\s+/g, ' ').trim()),
  );
}

describe('CoverageTiles', () => {
  it('shows the four numbers with their captions', () => {
    expect(tileTexts(render(COVERAGE, GAP))).toEqual([
      ['Your average coverage', '76%', 'of the required skills, per job'],
      ['Jobs you meet 100%', '1', 'of 4 jobs considered'],
      ['Distinct skills asked', '6', 'you have 2 of them'],
      ['Biggest gap', 'Docker', 'asked in 3 of 4 jobs'],
    ]);
  });

  it('uses the singular captions for a single job and a single skill', () => {
    const coverage = { ...COVERAGE, considered: 1, ownedDistinct: 1 };
    const gap = { ...GAP, skill: { ...GAP.skill, jobs: 1 } };

    const captions = tileTexts(render(coverage, gap)).map((tile) => tile[2]);

    expect(captions).toEqual([
      'of the required skills, per job',
      'of 1 job considered',
      'you have 1 of them',
      'asked in 1 of 1 job',
    ]);
  });

  it('shows a dash and a note when no skill is missing', () => {
    expect(tileTexts(render(COVERAGE, undefined))[3]).toEqual([
      'Biggest gap',
      '—',
      'You have every skill asked',
    ]);
  });
});
