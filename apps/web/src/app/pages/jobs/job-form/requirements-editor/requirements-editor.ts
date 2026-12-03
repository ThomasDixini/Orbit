import { Component, computed, model, signal } from '@angular/core';
import { fieldValue } from '../../../../core/forms/field-value';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { canAddRequirement } from '../../../../core/jobs/job-form-rules';
import { LEVEL_LABELS } from '../../../../core/jobs/job-labels';
import {
  JOB_REQUIREMENTS_MAX,
  JobRequirement,
  REQUIREMENT_LEVELS,
  RequirementLevel,
  SKILL_NAME_MAX,
  skillKey,
} from '../../../../core/jobs/jobs';

/**
 * Edits the skills a job asks for: removable chips plus a small row to add one with its level.
 * @example <app-requirements-editor [(requirements)]="requirements" />
 */
@Component({
  selector: 'app-requirements-editor',
  imports: [TranslatePipe],
  templateUrl: './requirements-editor.html',
  styleUrl: './requirements-editor.css',
})
export class RequirementsEditor {
  readonly requirements = model<readonly JobRequirement[]>([]);

  protected readonly levels = REQUIREMENT_LEVELS;
  protected readonly levelLabels = LEVEL_LABELS;
  protected readonly maxNameLength = SKILL_NAME_MAX;
  protected readonly maxRequirements = JOB_REQUIREMENTS_MAX;
  protected readonly name = signal('');
  protected readonly level = signal<RequirementLevel>('required');
  protected readonly canAdd = computed(() => canAddRequirement(this.requirements(), this.name()));
  protected readonly valueOf = fieldValue;

  protected add(): void {
    if (!this.canAdd()) return;
    const name = this.name().trim().replace(/\s+/g, ' ');
    this.requirements.update((current) => [...current, { name, level: this.level() }]);
    this.name.set('');
  }

  protected remove(requirement: JobRequirement): void {
    const key = skillKey(requirement.name);
    this.requirements.update((current) => current.filter((item) => skillKey(item.name) !== key));
  }

  protected chooseLevel(value: string): void {
    const level = REQUIREMENT_LEVELS.find((candidate) => candidate === value);
    if (level !== undefined) this.level.set(level);
  }

  protected addOnEnter(event: Event): void {
    event.preventDefault();
    this.add();
  }
}
