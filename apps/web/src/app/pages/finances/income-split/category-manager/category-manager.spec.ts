import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FinanceCategory, FinanceCategoryKind } from '../../../../core/finances/finance-references';
import { CategoryManager } from './category-manager';

const GROCERIES: FinanceCategory = { id: 'food', name: 'Groceries' };
const STOCKS: FinanceCategory = { id: 'stocks', name: 'Stocks', kind: 'investment' };
const MOVES: FinanceCategory = { id: 'moves', name: 'Moves', kind: 'transfer' };

interface KindChange {
  readonly categoryId: string;
  readonly kind: FinanceCategoryKind;
}

function render(categories: readonly FinanceCategory[]): {
  fixture: ComponentFixture<CategoryManager>;
  changes: KindChange[];
} {
  const fixture = TestBed.createComponent(CategoryManager);
  fixture.componentRef.setInput('categories', categories);
  const changes: KindChange[] = [];
  fixture.componentInstance.changeKind.subscribe((change) => changes.push(change));
  fixture.detectChanges();
  return { fixture, changes };
}

function root(fixture: ComponentFixture<CategoryManager>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function labelled(fixture: ComponentFixture<CategoryManager>, label: string): HTMLButtonElement {
  return root(fixture).querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
}

describe('CategoryManager', () => {
  it('tags an investment category', () => {
    const { fixture } = render([GROCERIES, STOCKS]);

    const tags = [...root(fixture).querySelectorAll('.ui-tag')].map((tag) =>
      tag.textContent?.trim(),
    );

    expect(tags).toEqual(['Investment']);
  });

  it('marks a regular category as an investment', () => {
    const { fixture, changes } = render([GROCERIES]);

    labelled(fixture, 'Ask which investment Groceries moved').click();

    expect(changes).toEqual([{ categoryId: 'food', kind: 'investment' }]);
  });

  it('turns an investment category back into a regular one', () => {
    const { fixture, changes } = render([STOCKS]);
    const button = labelled(fixture, 'Stop asking for an investment on Stocks');

    button.click();

    expect([button.getAttribute('aria-pressed'), changes]).toEqual([
      'true',
      [{ categoryId: 'stocks', kind: 'regular' }],
    ]);
  });

  it('marks a transfer category as an investment', () => {
    const { fixture, changes } = render([MOVES]);

    labelled(fixture, 'Ask which investment Moves moved').click();

    expect(changes).toEqual([{ categoryId: 'moves', kind: 'investment' }]);
  });
});
