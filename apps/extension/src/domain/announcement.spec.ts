import { describe, expect, it } from 'vitest';
import { jobCard } from '../testing/fakes';
import { Announcement, announcedJobs } from './announcement';

const GUPY = 'https://acme.gupy.io/jobs/7';

/** What a post announces, without what every job of a post has. */
function announced(changes: Partial<Announcement>) {
  const post = {
    author: 'Bia',
    text: 'Vaga .NET remota!\nVenha.',
    cards: [],
    links: [],
    ...changes,
  };
  return announcedJobs(post, 'Lima').map(({ address, obstacle }) => [address, obstacle]);
}

describe('announcedJobs', () => {
  it('names the job by the words of the post until its page tells its own', () => {
    const post = { author: 'Bia', text: '\nVaga .NET!\nVenha.', cards: [], links: [GUPY] };

    expect(announcedJobs(post, 'Lima')).toEqual([
      { title: 'Vaga .NET!', company: 'Bia', place: '', address: GUPY, announced: true },
    ]);
  });

  it('takes the LinkedIn job shown below the text, with its own words', () => {
    const post = { author: 'Bia', text: 'Vem!', cards: [jobCard('7')], links: [] };

    expect(announcedJobs(post, 'Lima')).toEqual([
      { ...jobCard('7'), address: 'https://www.linkedin.com/jobs/view/7/' },
    ]);
  });

  it('counts a job linked twice once', () => {
    const cards = [jobCard('7')];
    const links = ['https://www.linkedin.com/jobs/view/dev-net-7?trk=x'];

    expect(announced({ cards, links })).toEqual([
      ['https://www.linkedin.com/jobs/view/7/', undefined],
    ]);
    expect(announced({ links: [GUPY, `${GUPY}?utm_source=x`] })).toHaveLength(1);
  });

  it('prefers the job it can apply to over the rest of the links', () => {
    const links = ['https://vagas.example/vaga/1', GUPY, 'http://ASP.NET'];

    expect(announced({ links })).toEqual([[GUPY, undefined]]);
  });

  it('leaves a list of jobs to the user', () => {
    const other = 'https://acme.gupy.io/jobs/8';

    expect(announced({ links: [GUPY, other] })).toEqual([
      [GUPY, 'severalJobs'],
      [other, 'severalJobs'],
    ]);
  });

  it('passes over the links that are no job', () => {
    const links = [
      'http://ASP.NET',
      'https://acme.gupy.io/',
      'https://apps.apple.com/br/app/vagas/id1',
      'https://www.youtube.com/watch?v=1',
      'https://t.me/canaldevagas',
      'javascript:vaga()',
      'https://vagas.example/vaga/1',
      'https://forms.gle/abc',
    ];

    expect(announced({ links }).map(([address]) => address)).toEqual([
      'https://vagas.example/vaga/1',
      'https://forms.gle/abc',
    ]);
  });

  it.each([
    ['Envie seu currículo para rh@acme.com.br.', [['mailto:rh@acme.com.br', 'byEmail']]],
    ['Dúvidas? Fale com ana@acme.com', []],
    ['Vaga aberta, me chama no direct', []],
  ])('looks for an e-mail in "%s"', (text, expected) => {
    expect(announced({ text })).toEqual(expected);
  });

  it('is not taken in by who looks for a job', () => {
    const text = 'Estou em busca de uma nova oportunidade! Currículo: ana@example.com';

    expect(announced({ text, links: [GUPY] })).toEqual([]);
  });

  it.each([
    ['Vaga presencial em Campinas', 'elsewhere'],
    ['Vaga híbrida em Lima', undefined],
    ['Híbrido ou remoto, você escolhe', undefined],
    ['Vaga .NET', undefined],
  ])('checks where one has to be in "%s"', (text, obstacle) => {
    expect(announced({ text, links: [GUPY] })).toEqual([[GUPY, obstacle]]);
  });

  it('believes the card about the place, not the text', () => {
    const cards = [{ ...jobCard('7'), place: 'Rio de Janeiro, RJ (Presencial)' }];

    expect(announced({ text: 'Também temos vagas remotas', cards })[0][1]).toBe('elsewhere');
  });
});
