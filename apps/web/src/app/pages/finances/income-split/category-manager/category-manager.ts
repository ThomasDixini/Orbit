import { Component, computed, input, output, signal } from '@angular/core';
import { fieldValue } from '../../../../core/forms/field-value';
import {
  FinanceCategory,
  FinanceCategoryKind,
  MAX_CATEGORY_NAME_LENGTH,
  isCategoryNameTaken,
  isInvestmentCategory,
  isTransferCategory,
} from '../../../../core/finances/finance-references';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

/**
 * Where finance categories are created, renamed and deleted, and marked as transfers (money that only
 * moves between accounts, never income nor an expense) or as investments (recording money under them
 * asks which investment it moved). A category with transactions cannot be
 * deleted: the API refuses it and says so.
 */
@Component({
  selector: 'app-category-manager',
  imports: [TranslatePipe],
  templateUrl: './category-manager.html',
  styleUrl: './category-manager.css',
})
export class CategoryManager {
  readonly categories = input.required<readonly FinanceCategory[]>();
  readonly add = output<string>();
  readonly rename = output<{ categoryId: string; name: string }>();
  /** A category switched between counting as income and expenses, only moving money, or moving an investment. */
  readonly changeKind = output<{ categoryId: string; kind: FinanceCategoryKind }>();
  readonly remove = output<string>();

  protected readonly maxNameLength = MAX_CATEGORY_NAME_LENGTH;
  protected readonly newName = signal('');
  /** The category being renamed, and what is typed for it so far. */
  protected readonly renaming = signal<{ id: string; name: string } | undefined>(undefined);

  protected readonly newNameError = computed(() =>
    isCategoryNameTaken(this.categories(), this.newName())
      ? 'A category with this name already exists.'
      : undefined,
  );
  protected readonly canAdd = computed(
    () => this.newName().trim() !== '' && this.newNameError() === undefined,
  );
  protected readonly renameError = computed(() => {
    const draft = this.renaming();
    return draft !== undefined && isCategoryNameTaken(this.categories(), draft.name, draft.id)
      ? 'A category with this name already exists.'
      : undefined;
  });
  protected readonly canRename = computed(
    () => (this.renaming()?.name.trim() ?? '') !== '' && this.renameError() === undefined,
  );

  protected submitNew(event: SubmitEvent): void {
    event.preventDefault();
    if (!this.canAdd()) return;
    this.add.emit(this.newName().trim());
    this.newName.set('');
  }

  protected startRename(category: FinanceCategory): void {
    this.renaming.set({ id: category.id, name: category.name });
  }

  protected typeRename(event: Event): void {
    this.renaming.update((draft) =>
      draft === undefined ? draft : { ...draft, name: fieldValue(event) },
    );
  }

  protected submitRename(event: SubmitEvent): void {
    event.preventDefault();
    const draft = this.renaming();
    if (draft === undefined || !this.canRename()) return;
    this.rename.emit({ categoryId: draft.id, name: draft.name.trim() });
    this.renaming.set(undefined);
  }

  protected cancelRename(): void {
    this.renaming.set(undefined);
  }

  protected readonly isTransfer = isTransferCategory;

  /** Flips the category between a transfer (money that only moves) and a regular one. */
  protected toggleKind(category: FinanceCategory): void {
    const kind: FinanceCategoryKind = isTransferCategory(category) ? 'regular' : 'transfer';
    this.changeKind.emit({ categoryId: category.id, kind });
  }

  protected readonly isInvestment = isInvestmentCategory;

  /** Flips the category between moving an investment and a regular one. */
  protected toggleInvestment(category: FinanceCategory): void {
    const kind: FinanceCategoryKind = isInvestmentCategory(category) ? 'regular' : 'investment';
    this.changeKind.emit({ categoryId: category.id, kind });
  }

  protected readonly valueOf = fieldValue;
}
