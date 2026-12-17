// Usage: node build.js          production build into ./dist
//        node build.js --serve  dev server with rebuild on change
import { readdirSync, rmSync } from 'node:fs';
import { join, parse } from 'node:path';
import * as esbuild from 'esbuild';

const PORT = 8000;
const ASSETS_DIR = 'app/assets';

const serve = process.argv.includes('--serve');
const outdir = serve ? 'public' : 'dist';
// Relative in development, so it works on both localhost and 127.0.0.1
const baseUrl = serve
  ? './'
  : 'https://sensebox.github.io/opensensemap-widget/';

// Copy everything in app/assets as is, keeping the directory structure
const assets = readdirSync(ASSETS_DIR, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && !entry.name.startsWith('.'))
  .map(entry => {
    const file = join(entry.parentPath, entry.name);
    const { dir, name } = parse(file.slice(ASSETS_DIR.length + 1));

    return { in: file, out: join(dir, name) };
  });

const options = {
  entryPoints: [
    { in: 'app/script.js', out: 'script' },
    { in: 'app/style.css', out: 'style' },
    ...assets
  ],
  outdir,
  bundle: true,
  minify: !serve,
  sourcemap: serve,
  target: ['chrome109', 'edge109', 'firefox115', 'safari15.6', 'ios15.6'],
  define: { WIDGET_BASE_URL: JSON.stringify(baseUrl) },
  // Fonts are copied with the assets, so leave their urls in the css untouched
  external: ['fonts/*', 'css/webfonts/*'],
  loader: {
    '.html': 'copy',
    '.svg': 'copy',
    '.eot': 'copy',
    '.ttf': 'copy',
    '.woff': 'copy',
    '.woff2': 'copy'
  },
  logLevel: 'info'
};

rmSync(outdir, { recursive: true, force: true });

if (serve) {
  const context = await esbuild.context(options);
  await context.watch();
  await context.serve({ host: '127.0.0.1', port: PORT, servedir: outdir });
} else {
  await esbuild.build(options);
}
