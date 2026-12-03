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

    expect(translator.translate('3 sent · 1 saved to apply')).toBe(
      '3 enviadas · 1 salvas para aplicar',
    );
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

  it('fills the name of a skill into the remove label', () => {
    expect(portugueseTranslator().translate('Remove {name}', { name: 'C#' })).toBe('Remover C#');
  });
});
