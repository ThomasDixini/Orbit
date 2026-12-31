import { cp, rm } from 'node:fs/promises';
import { build } from 'esbuild';

// Chrome loads content scripts as plain files, so each entry becomes one file without imports.
await rm('dist', { recursive: true, force: true });
await cp('public', 'dist', { recursive: true });
await build({
  entryPoints: {
    background: 'src/background.ts',
    content: 'src/content.ts',
    'page-world': 'src/page-world.ts',
    site: 'src/site.ts',
    options: 'src/ui/options.ts',
  },
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  outdir: 'dist',
});
