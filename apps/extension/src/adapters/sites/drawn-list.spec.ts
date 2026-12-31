import { beforeEach, describe, expect, it } from 'vitest';
import { DrawnList } from './drawn-list';

const WAITS = { open: 300, search: 300 };
let picked: string[];

/** A list like Greenhouse's: only the start of a press opens it, and its options come from a search. */
function drawList(options: (typed: string) => readonly string[]): DrawnList {
  document.body.innerHTML = '<div id="control"><input><div id="menu"></div></div>';
  const [control, field] = [document.querySelector('#control')!, document.querySelector('input')!];
  const menu = document.querySelector('#menu')!;
  const draw = () => {
    menu.replaceChildren(
      ...options(field.value).map((words) => {
        const option = document.createElement('div');
        option.className = 'option';
        option.textContent = words;
        option.addEventListener('click', () => picked.push(words));
        return option;
      }),
    );
  };
  control.addEventListener('mousedown', draw);
  field.addEventListener('input', () => setTimeout(draw, 20));
  field.addEventListener('blur', () => menu.replaceChildren());
  document.body.addEventListener('click', ({ target }) => {
    if (target === document.body) menu.replaceChildren();
  });
  return new DrawnList(control as HTMLElement, '.option', WAITS);
}

beforeEach(() => {
  picked = [];
});

describe('DrawnList', () => {
  it('reads the options and leaves the list closed', async () => {
    expect(await drawList(() => ['Sim', 'Não']).readOptions()).toEqual(['Sim', 'Não']);
    expect(document.querySelectorAll('.option')).toHaveLength(0);
  });

  it('picks an option by its words', async () => {
    await drawList(() => ['Sim', 'Não']).pick('Não');

    expect(picked).toEqual(['Não']);
  });

  it('has nothing to read in a list that only searches', async () => {
    expect(await drawList(() => []).readOptions()).toEqual([]);
  });

  it('searches the city and picks the one of the right state', async () => {
    const cities = ['Campinas, Goias, Brazil', 'Campinas, Sao Paulo, Brazil'];

    await drawList((typed) => (typed === 'Campinas' ? cities : [])).search('Campinas, SP');

    expect(picked).toEqual(['Campinas, Sao Paulo, Brazil']);
  });

  // Seen on jobs.lever.co: it searches a moment after a key, with whatever the field holds by then.
  it('searches where only a key starts the search', async () => {
    document.body.innerHTML = '<input><div id="menu"></div>';
    const field = document.querySelector('input')!;
    const draw = () => {
      const option = document.createElement('div');
      option.className = 'option';
      option.textContent = `${field.value}, São Paulo, BRA`;
      option.addEventListener('mousedown', () => picked.push('city'));
      document.querySelector('#menu')!.replaceChildren(option);
    };
    field.addEventListener('keydown', () => setTimeout(draw, 20));

    await new DrawnList(field, '.option', WAITS).search('Campinas, SP');

    expect([picked, field.value]).toEqual([['city'], 'Campinas']);
  });

  it('picks nothing when the search does not find it', async () => {
    await drawList(() => ['Campo Grande']).search('Campinas, SP');

    expect(picked).toEqual([]);
  });
});
