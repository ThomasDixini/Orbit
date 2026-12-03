import { ModuleSection } from '../modules/module-section';

/** Tabs of the Job Search module, in header order. */
export const JOBS_SECTIONS: readonly ModuleSection[] = [
  { label: 'Dashboard', path: '/jobs', matchesChildren: false },
  { label: 'Applications', path: '/jobs/applications', matchesChildren: false },
  { label: 'Skills', path: '/jobs/skills', matchesChildren: false },
];
