import { Question } from '../../domain/question';
import { all, textOf } from '../page/dom';

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const FIELDS = 'input:not([type=radio],[type=checkbox],[type=file],[type=hidden]),textarea,select';
const RADIOS = 'input[type=radio]';
const CONTROLS = 'input,textarea,select,button';
const NEARBY_LEVELS = 3;
export const RESUMES = '#easyApplyUploadedResumeRef';

/**
 * Every question of the open page of the form, without the choice of resume.
 * @example readQuestions(dialog)[0].label // 'Pretensão salarial (CLT)?'
 */
export function readQuestions(form: Element): Question[] {
  return [
    ...all<Field>(form, FIELDS).map(typedQuestion),
    ...groupsOf(form).map(groupQuestion),
    ...all<HTMLInputElement>(form, 'input[type=checkbox]').map(boxQuestion),
  ];
}

/**
 * What LinkedIn wrote beside the answers it refused: it stays on the page and says why only there.
 * @example readRefusals(dialog) // ['Pretensão salarial (CLT)?: Valor inválido']
 */
export function readRefusals(form: Element): string[] {
  const typed = all<Field>(form, FIELDS).map((field) => [
    typedQuestion(field).label,
    remark(field),
  ]);
  const groups = groupsOf(form).map((group) => [
    groupQuestion(group).label,
    textBeside(group, 'nextElementSibling'),
  ]);
  return [...typed, ...groups].filter(([, text]) => text !== '').map((parts) => parts.join(': '));
}

/** The radios of the group with this name. */
export function radiosNamed(form: Element, name: string): HTMLInputElement[] {
  return all<HTMLInputElement>(form, RADIOS).filter((radio) => radio.name === name);
}

/**
 * The option a radio stands for. LinkedIn names every radio after the question, so the option is the text beside it.
 * @example optionText(radio) // 'Yes'
 */
export function optionText(radio: HTMLInputElement): string {
  const own = textOf(radio.labels?.[0]);
  let box = radio.parentElement;
  while (own === '' && box !== null && box.querySelectorAll(RADIOS).length === 1) {
    if (textOf(box) !== '') return textOf(box);
    box = box.parentElement;
  }
  return own;
}

function typedQuestion(field: Field): Question {
  const written = textOf(field.labels?.[0]) || (field.getAttribute('aria-label') ?? '');
  const list = field instanceof HTMLSelectElement;
  return {
    id: `field:${field.id}`,
    label: withoutMark(written),
    kind: list ? 'choice' : 'text',
    required: field.required || isMarked(written),
    options: list ? [...field.options].map((option) => textOf(option)).filter(Boolean) : [],
    current: list ? textOf(field.selectedOptions[0]) : field.value,
  };
}

function groupsOf(form: Element): HTMLElement[] {
  return all<HTMLElement>(form, 'fieldset').filter(
    (group) => group.querySelector(RADIOS) !== null && group.querySelector(RESUMES) === null,
  );
}

function groupQuestion(group: HTMLElement): Question {
  const radios = all<HTMLInputElement>(group, RADIOS);
  const heading =
    textOf(group.querySelector('legend')) || textBeside(group, 'previousElementSibling');
  const checked = radios.find((radio) => radio.checked);
  return {
    id: `group:${radios[0].name}`,
    label: withoutMark(heading || (radios[0].getAttribute('aria-label') ?? '')),
    kind: 'choice',
    required: isMarked(heading) || radios.some((radio) => radio.required),
    options: radios.map(optionText),
    current: checked === undefined ? '' : optionText(checked),
  };
}

function boxQuestion(box: HTMLInputElement): Question {
  const written = box.getAttribute('aria-label') ?? textOf(box.labels?.[0]);
  return {
    id: `field:${box.id}`,
    label: withoutMark(written),
    kind: 'checkbox',
    required: box.required || isMarked(written),
    options: [],
    current: box.checked ? 'yes' : '',
  };
}

/** The text right before or after a group, which may sit one or two boxes further out. */
function textBeside(group: Element, side: 'previousElementSibling' | 'nextElementSibling'): string {
  let box: Element | null = group;
  for (let level = 0; box !== null && level < NEARBY_LEVELS; level += 1) {
    const beside: Element | null = box[side];
    if (beside !== null) return beside.querySelector(CONTROLS) === null ? textOf(beside) : '';
    box = box.parentElement;
  }
  return '';
}

/** The remark under a field, without the live counter of characters. */
function remark(field: Field): string {
  const ids = (field.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
  const boxes = ids.map((id) => field.ownerDocument.getElementById(id));
  return boxes
    .flatMap((box) => (box === null ? [] : all(box, '*')))
    .filter((part) => part.children.length === 0 && part.closest('[aria-live]') === null)
    .map(textOf)
    .join(' ')
    .trim();
}

function isMarked(text: string): boolean {
  return text.endsWith('*');
}

function withoutMark(text: string): string {
  return isMarked(text) ? text.slice(0, -1).trimEnd() : text;
}
