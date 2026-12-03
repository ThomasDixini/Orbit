import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  LEVEL_LABELS,
  SOURCE_LABELS,
  STATUS_LABELS,
  WORK_MODE_LABELS,
} from '../../jobs/job-labels';
import { Translator } from '../translator';
import { PT_BR_ANALYSES } from './pt-br-analyses';
import { PT_BR_FINANCES } from './pt-br-finances';
import { PT_BR_JOBS } from './pt-br-jobs';
import { PT_BR_LANDING } from './pt-br-landing';
import { PT_BR_ROUTINES } from './pt-br-routines';
import { PT_BR_SAMPLES } from './pt-br-samples';
import { PT_BR_SENTENCES } from './pt-br-sentences';
import { PT_BR_TRANSFERS_INVOICES } from './pt-br-transfers-invoices';

const OTHER_DICTIONARIES: readonly Readonly<Record<string, string>>[] = [
  PT_BR_ANALYSES,
  PT_BR_FINANCES,
  PT_BR_LANDING,
  PT_BR_ROUTINES,
  PT_BR_SAMPLES,
  PT_BR_SENTENCES,
  PT_BR_TRANSFERS_INVOICES,
];

/** Keys the jobs dictionary shares with another one but translates differently. */
function conflictingKeys(): string[] {
  return OTHER_DICTIONARIES.flatMap((dictionary) =>
    Object.keys(PT_BR_JOBS).filter(
      (key) => key in dictionary && dictionary[key] !== PT_BR_JOBS[key],
    ),
  );
}

function portugueseTranslator(): Translator {
  TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'pt-BR' }] });
  return TestBed.inject(Translator);
}

function translated(labels: Readonly<Record<string, string>>): string[] {
  const translator = portugueseTranslator();
  return Object.values(labels).map((label) => translator.translate(label));
}

describe('Job Search in Portuguese', () => {
  // Regression: a jobs key "View" once overrode the investments' "Ver", since one key has one translation.
  it('never retranslates a text another module already translates', () => {
    expect(conflictingKeys()).toEqual([]);
  });

  it('names the module and its sections', () => {
    const translator = portugueseTranslator();

    expect(
      ['Job Search', 'Dashboard', 'Applications', 'Skills', 'New job'].map((text) =>
        translator.translate(text),
      ),
    ).toEqual(['Vagas', 'Painel', 'Candidaturas', 'Skills', 'Nova vaga']);
  });

  it('translates the route titles part by part', () => {
    const translator = portugueseTranslator();

    expect(translator.translate('Applications · Job Search')).toBe('Candidaturas · Vagas');
  });

  it('translates the statuses', () => {
    expect(translated(STATUS_LABELS)).toEqual([
      'Salva',
      'Aplicada',
      'Em análise',
      'Entrevista',
      'Oferta',
      'Recusada',
    ]);
  });

  it('translates the sources', () => {
    expect(translated(SOURCE_LABELS)).toEqual([
      'LinkedIn',
      'Gupy',
      'Indeed',
      'Glassdoor',
      'Indicação',
      'Site da empresa',
      'Outro',
    ]);
  });

  it('translates the work modes', () => {
    expect(translated(WORK_MODE_LABELS)).toEqual(['Remoto', 'Híbrido', 'Presencial']);
  });

  it('translates the requirement levels', () => {
    expect(translated(LEVEL_LABELS)).toEqual(['Obrigatória', 'Desejável']);
  });

  it('fills the counts into the Applications subtitle, also when already filled by code', () => {
    const translator = portugueseTranslator();

    expect(translator.translate('3 sent · 2 saved to apply')).toBe(
      '3 enviadas · 2 salvas para aplicar',
    );
  });

  it('uses the singular for each count of the Applications subtitle independently', () => {
    const translator = portugueseTranslator();

    expect(
      ['1 sent · 0 saved to apply', '0 sent · 1 saved to apply'].map((text) =>
        translator.translate(text),
      ),
    ).toEqual(['1 enviada · 0 salvas para aplicar', '0 enviadas · 1 salva para aplicar']);
  });

  it('uses the singular for one job on the Dashboard', () => {
    const translator = portugueseTranslator();

    expect(
      [
        translator.translate('Since October 20 · 1 job mapped'),
        translator.translate('{skill} · 1 job', { skill: 'Docker' }),
        translator.translate('{responded} of 1 responded', { responded: 1 }),
      ].join('|'),
    ).toBe('Desde October 20 · 1 vaga mapeada|Docker · 1 vaga|1 de 1 respondeu');
  });

  it('translates the Applications toolbar', () => {
    const translator = portugueseTranslator();

    expect(
      ['Search jobs', 'Board', 'List', 'All sites', 'No job matches these filters.'].map((text) =>
        translator.translate(text),
      ),
    ).toEqual([
      'Buscar vaga',
      'Quadro',
      'Lista',
      'Todos os sites',
      'Nenhuma vaga corresponde a esses filtros.',
    ]);
  });

  it('fills the requirement match of a card', () => {
    const translator = portugueseTranslator();

    expect(translator.translate('You meet {met} of {total}', { met: 1, total: 2 })).toBe(
      'Você atende 1 de 2',
    );
  });

  it('translates the job detail actions and the update error', () => {
    const translator = portugueseTranslator();

    expect(
      [
        'Undo last move',
        'Delete this job and its history?',
        'Could not update the job.',
        'Move to',
        'Move',
      ].map((text) => translator.translate(text)),
    ).toEqual([
      'Desfazer última mudança',
      'Excluir esta vaga e o histórico dela?',
      'Não foi possível atualizar a vaga.',
      'Mover para',
      'Mover',
    ]);
  });

  it('translates the Dashboard texts with their values', () => {
    const translator = portugueseTranslator();

    expect(
      [
        translator.translate('Since 1 de nov. · 3 jobs mapped'),
        translator.translate('{responded} of {applied} responded', { responded: 1, applied: 2 }),
        translator.translate('{skill} · {count} jobs', { skill: 'Docker', count: 2 }),
        translator.translate('Study {skill}', { skill: 'Docker' }),
        translator.translate('Sent'),
        translator.translate('Reached interview'),
      ].join('|'),
    ).toBe(
      'Desde 1 de nov. · 3 vagas mapeadas|1 de 2 responderam|Docker · 2 vagas|Estudar Docker|Aplicadas|Chegaram à entrevista',
    );
  });

  it('fills the name of a skill into the remove label', () => {
    expect(portugueseTranslator().translate('Remove {name}', { name: 'C#' })).toBe('Remover C#');
  });

  it('translates the Skills page with singular and plural counts', () => {
    const translator = portugueseTranslator();

    expect(
      [
        translator.translate('What the market is asking for'),
        translator.translate('of 1 job considered'),
        translator.translate('of {count} jobs considered', { count: 3 }),
        translator.translate('you have {count} of them', { count: 2 }),
        translator.translate('asked in {jobs} of {total} jobs', { jobs: 2, total: 4 }),
        translator.translate('In 1 job · required in {required}', { required: 1 }),
        translator.translate('In {count} jobs · required in {required}', {
          count: 3,
          required: 2,
        }),
        translator.translate('1 job'),
        translator.translate('{count} jobs', { count: 4 }),
        translator.translate("I don't have it"),
      ].join('|'),
    ).toBe(
      'O que o mercado está pedindo|de 1 vaga considerada|de 3 vagas consideradas|você tem 2 delas|pedida em 2 de 4 vagas|Em 1 vaga · obrigatória em 1|Em 3 vagas · obrigatória em 2|1 vaga|4 vagas|Não tenho',
    );
  });
});
