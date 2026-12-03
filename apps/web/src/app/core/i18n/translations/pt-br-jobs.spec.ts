import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  LEVEL_LABELS,
  SOURCE_LABELS,
  STATUS_LABELS,
  WORK_MODE_LABELS,
} from '../../jobs/job-labels';
import { Translator } from '../translator';

function portugueseTranslator(): Translator {
  TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'pt-BR' }] });
  return TestBed.inject(Translator);
}

function translated(labels: Readonly<Record<string, string>>): string[] {
  const translator = portugueseTranslator();
  return Object.values(labels).map((label) => translator.translate(label));
}

describe('Job Search in Portuguese', () => {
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

  it('fills the name of a skill into the remove label', () => {
    expect(portugueseTranslator().translate('Remove {name}', { name: 'C#' })).toBe('Remover C#');
  });
});
