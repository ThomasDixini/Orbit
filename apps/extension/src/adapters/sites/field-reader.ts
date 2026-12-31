import { SEVERAL } from '../../domain/answers';
import { Question, QuestionKind } from '../../domain/question';
import { all, isShown, textOf } from '../page/dom';
import { SiteRecipe } from './recipes';

const NATIVE =
  'input:not([type=hidden],[type=file],[type=submit],[type=button],[type=search]),textarea,select';
const NOT_ASKED = '[disabled],[tabindex="-1"],[aria-hidden=true]';
const NEEDED = '[required],[aria-required=true]';
const MARK = /\s*[*✱]\s*$/;
// Some sites start the phone with the code of the country, which is no answer yet.
const DIAL_CODE = /^\+\d{1,3}$/;
const NAME_PARTS: Readonly<Record<string, Question['namePart']>> = {
  'given-name': 'given',
  'family-name': 'family',
};

/** A question of the page with the parts that take its answer. */
export interface FieldGroup {
  readonly question: Question;
  readonly parts: readonly HTMLElement[];
  /** The site draws the list itself, so its options are known only once it is open. */
  readonly drawn: boolean;
}

/**
 * The questions the form shows, in page order. The options of the lists a site draws itself are still missing.
 * @example readGroups(form, RECIPES.Lever)[0].question.label // 'Full name'
 */
export function readGroups(form: Element, recipe: SiteRecipe): FieldGroup[] {
  const controls = controlsOf(form, recipe);
  const groups = new Map<unknown, HTMLElement[]>();
  for (const control of controls) {
    const key = groupKey(control, () => titleOf(control, controls, form, recipe));
    groups.set(key, [...(groups.get(key) ?? []), control]);
  }
  return [...groups.values()].map((parts) =>
    describe(parts, titleOf(parts[0], controls, form, recipe), recipe),
  );
}

/** The words of an option: beside its radio or box, or on its button. */
export function optionLabel(part: Element): string {
  const field = part instanceof HTMLInputElement ? part : undefined;
  return textOf(field?.labels?.[0]) || (field?.value ?? textOf(part));
}

function controlsOf(form: Element, recipe: SiteRecipe): HTMLElement[] {
  const drawn = [recipe.lists, recipe.buttons].filter((part) => part !== undefined).join();
  const wanted = [NATIVE, drawn].filter(Boolean).join();
  return all<HTMLElement>(form, wanted).filter((control) => {
    const inside = drawn !== '' && control.parentElement?.closest(drawn);
    const ignored = recipe.ignored !== undefined && control.closest(recipe.ignored);
    return !inside && !ignored && !control.matches(NOT_ASKED) && isSeen(control);
  });
}

/** A box or radio may be hidden behind the drawing of its label. */
function isSeen(control: HTMLElement): boolean {
  const labels = control instanceof HTMLInputElement ? [...(control.labels ?? [])] : [];
  return isShown(control) || labels.some(isShown);
}

function groupKey(control: HTMLElement, title: () => Element | undefined): unknown {
  if (isInput(control, 'radio')) return `radio:${control.name}`;
  return isInput(control, 'checkbox') ? (title() ?? control) : control;
}

/** The nearest title above the field, looking no further than the box that has fields of another question. */
function titleOf(
  control: HTMLElement,
  controls: readonly HTMLElement[],
  form: Element,
  recipe: SiteRecipe,
): Element | undefined {
  let box = control.parentElement;
  while (box !== null && form.contains(box)) {
    const around = box;
    if (controls.some((other) => around.contains(other) && !arePeers(control, other))) return;
    const title = all(around, recipe.titles).find((words) => isTitle(words));
    if (title !== undefined) return title;
    box = box.parentElement;
  }
  return undefined;
}

function arePeers(one: HTMLElement, other: HTMLElement): boolean {
  if (one === other) return true;
  if (isInput(one, 'radio') && isInput(other, 'radio')) return one.name === other.name;
  return isInput(one, 'checkbox') && isInput(other, 'checkbox');
}

function isTitle(words: Element): boolean {
  const field = words instanceof HTMLLabelElement ? words.control : null;
  const namesAnOption = field !== null && field.matches('[type=radio],[type=checkbox]');
  return !namesAnOption && textOf(words) !== '';
}

function isInput(element: Element, type: string): element is HTMLInputElement {
  return element instanceof HTMLInputElement && element.type === type;
}

function describe(
  parts: readonly HTMLElement[],
  title: Element | undefined,
  recipe: SiteRecipe,
): FieldGroup {
  const written = writtenLabel(parts, title);
  const label = written.replace(MARK, '');
  const kind = kindOf(parts, recipe);
  const autocomplete = parts[0].getAttribute('autocomplete') ?? '';
  const question: Question = {
    id: idOf(parts[0]) || label,
    label,
    kind,
    required: MARK.test(written) || isNeeded(parts, title, recipe),
    options: optionsOf(parts, recipe),
    current: currentOf(parts, kind, recipe),
    namePart: NAME_PARTS[autocomplete],
  };
  return { question, parts, drawn: isDrawnList(parts[0], recipe) };
}

function writtenLabel(parts: readonly HTMLElement[], title: Element | undefined): string {
  const [first] = parts;
  const own = 'labels' in first ? textOf((first as HTMLInputElement).labels?.[0]) : '';
  // One box under a title says what it agrees to only in its own words.
  if (parts.length === 1 && isInput(first, 'checkbox'))
    return [textOf(title), own].filter(Boolean).join(' ');
  return textOf(title) || own || first.getAttribute('aria-label') || placeholderOf(first);
}

function placeholderOf(control: Element): string {
  return control.getAttribute('placeholder') ?? '';
}

function kindOf(parts: readonly HTMLElement[], recipe: SiteRecipe): QuestionKind {
  const [first] = parts;
  if (isInput(first, 'checkbox')) return parts.length === 1 ? 'checkbox' : 'choices';
  if (recipe.searches !== undefined && first.matches(recipe.searches)) return 'search';
  const picks = isInput(first, 'radio') || first instanceof HTMLSelectElement;
  return picks || isDrawnList(first, recipe) || isButtonRow(first, recipe) ? 'choice' : 'text';
}

function isDrawnList(control: Element, recipe: SiteRecipe): boolean {
  return recipe.lists !== undefined && control.matches(recipe.lists);
}

function isButtonRow(control: Element, recipe: SiteRecipe): boolean {
  return recipe.buttons !== undefined && control.matches(recipe.buttons);
}

function optionsOf(parts: readonly HTMLElement[], recipe: SiteRecipe): readonly string[] {
  const [first] = parts;
  if (isButtonRow(first, recipe)) return all(first, 'button').map(optionLabel);
  // The first line of a list is often "Select...", which has no value.
  if (first instanceof HTMLSelectElement)
    return [...first.options].filter((option) => option.value !== '').map(textOf);
  const several = isInput(first, 'radio') || parts.length > 1;
  return several ? parts.map(optionLabel) : [];
}

function currentOf(parts: readonly HTMLElement[], kind: QuestionKind, recipe: SiteRecipe): string {
  const [first] = parts;
  if (kind === 'checkbox') return (first as HTMLInputElement).checked ? 'yes' : '';
  if (isInput(first, 'radio') || kind === 'choices') {
    const checked = parts.filter((part) => (part as HTMLInputElement).checked);
    return checked.map(optionLabel).join(`${SEVERAL} `);
  }
  if (isButtonRow(first, recipe)) return textOf(first.querySelector('[aria-pressed=true]'));
  if (first instanceof HTMLSelectElement)
    return first.value === '' ? '' : textOf(first.selectedOptions[0]);
  if ('value' in first) return String(first.value).replace(DIAL_CODE, '');
  return pickedOf(first, recipe);
}

/** What a list drawn by the site shows as picked, and not its invitation to pick. */
function pickedOf(list: Element, recipe: SiteRecipe): string {
  const kept = list.querySelector<HTMLInputElement>('input[name][tabindex="-1"]');
  if (recipe.picked === undefined || kept?.value === '') return '';
  return textOf(list.querySelector(recipe.picked));
}

function isNeeded(
  parts: readonly HTMLElement[],
  title: Element | undefined,
  recipe: SiteRecipe,
): boolean {
  const box = parts[0].closest('fieldset,[role=group],[role=radiogroup]');
  const marked = title !== undefined && isMarked(title);
  const needed = (part: Element) => part.matches(NEEDED) || part.querySelector(NEEDED) !== null;
  const listed = recipe.required !== undefined && parts[0].matches(recipe.required);
  return marked || listed || parts.some(needed) || box?.matches(NEEDED) === true;
}

function isMarked(title: Element): boolean {
  return title.querySelector('.required') !== null || /(^|[\s_-])required/.test(title.className);
}

function idOf(control: Element): string {
  const field = control.matches('input,textarea,select')
    ? control
    : control.querySelector('input[id],input[name]');
  const radio = field !== null && isInput(field, 'radio');
  return (!radio && field?.id) || (field?.getAttribute('name') ?? '');
}
