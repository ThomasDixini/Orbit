import { ComponentFixture, TestBed } from '@angular/core/testing';
import { JobRequirement } from '../../../../core/jobs/jobs';
import { RequirementsEditor } from './requirements-editor';

function render(initial: readonly JobRequirement[] = []): ComponentFixture<RequirementsEditor> {
  const fixture = TestBed.createComponent(RequirementsEditor);
  fixture.componentRef.setInput('requirements', initial);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<RequirementsEditor>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function typeSkill(fixture: ComponentFixture<RequirementsEditor>, value: string): void {
  const input = root(fixture).querySelector<HTMLInputElement>('input[name="skill"]')!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  fixture.detectChanges();
}

function chooseLevel(fixture: ComponentFixture<RequirementsEditor>, value: string): void {
  const select = root(fixture).querySelector<HTMLSelectElement>('select[name="level"]')!;
  select.value = value;
  select.dispatchEvent(new Event('change'));
  fixture.detectChanges();
}

function addButton(fixture: ComponentFixture<RequirementsEditor>): HTMLButtonElement {
  return root(fixture).querySelector<HTMLButtonElement>('.add-row button')!;
}

function chipNames(fixture: ComponentFixture<RequirementsEditor>): string[] {
  return [...root(fixture).querySelectorAll('.chip-name')].map((node) => node.textContent!.trim());
}

describe('RequirementsEditor', () => {
  it('adds a skill as a required chip by default and clears the field', () => {
    const fixture = render();

    typeSkill(fixture, '  Node   JS ');
    addButton(fixture).click();
    fixture.detectChanges();

    expect(fixture.componentInstance.requirements()).toEqual([
      { name: 'Node JS', level: 'required' },
    ]);
    expect(root(fixture).querySelector<HTMLInputElement>('input[name="skill"]')!.value).toBe('');
  });

  it('adds a skill with the chosen level', () => {
    const fixture = render();

    chooseLevel(fixture, 'desired');
    typeSkill(fixture, 'Docker');
    addButton(fixture).click();

    expect(fixture.componentInstance.requirements()).toEqual([
      { name: 'Docker', level: 'desired' },
    ]);
  });

  it('adds on Enter without submitting a surrounding form', () => {
    const fixture = render();
    typeSkill(fixture, 'SQL');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });

    root(fixture).querySelector('input[name="skill"]')!.dispatchEvent(enter);

    expect(enter.defaultPrevented).toBe(true);
    expect(fixture.componentInstance.requirements()).toHaveLength(1);
  });

  it('blocks a duplicate skill key', () => {
    const fixture = render([{ name: 'C#', level: 'required' }]);

    typeSkill(fixture, ' c# ');

    expect(addButton(fixture).disabled).toBe(true);
  });

  it('blocks a thirty-first skill', () => {
    const full = Array.from({ length: 30 }, (_, index) => ({
      name: `skill ${index}`,
      level: 'desired' as const,
    }));
    const fixture = render(full);

    typeSkill(fixture, 'one more');

    expect(addButton(fixture).disabled).toBe(true);
  });

  it('removes a skill with its chip button', () => {
    const fixture = render([
      { name: 'C#', level: 'required' },
      { name: 'SQL', level: 'desired' },
    ]);

    root(fixture).querySelector<HTMLButtonElement>('.chip-remove')!.click();
    fixture.detectChanges();

    expect(chipNames(fixture)).toEqual(['SQL']);
  });

  it('labels each chip with its level', () => {
    const fixture = render([{ name: 'SQL', level: 'desired' }]);

    expect(root(fixture).querySelector('.chip-level')!.textContent!.trim()).toBe('Desired');
  });
});
