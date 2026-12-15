import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { synchronisierePluginManifest } from './sync-themes.mjs';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

/** Verbindliche ImportMap-Externals aus SidelineOS-Core (index.html / pluginRuntime.ts). */
const CORE_IMPORTMAP_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  'lucide-react',
  '@sidelineos/plugin-sdk',
];

/**
 * Erzeugt ein strikt auf `.sideline-themepack-root` gekapseltes `dist/client.css`,
 * das SidelineOS-Core automatisch über `pluginLoader.ts` nachlädt, ohne Core-Styles zu überschreiben.
 */
async function buildClientCss() {
  const stylesPath = path.join(ROOT_DIR, 'src/styles.css');
  const cssSource = await fs.readFile(stylesPath, 'utf8');
  const scanner = new Scanner({
    sources: [
      { base: path.join(ROOT_DIR, 'src'), pattern: 'client.tsx', negated: false },
      { base: path.join(ROOT_DIR, 'src/client'), pattern: '**/*.{ts,tsx}', negated: false },
    ],
  });
  const candidates = scanner.scan();
  const compiler = await compile(cssSource, {
    base: ROOT_DIR,
    onDependency() {},
  });

  let output = compiler.build(candidates);
  output = output
    .replaceAll(':root, :host {', '.sideline-themepack-root {')
    .replaceAll(
      '*, ::before, ::after, ::backdrop {',
      '.sideline-themepack-root *, .sideline-themepack-root ::before, .sideline-themepack-root ::after, .sideline-themepack-root ::backdrop {'
    );

  await fs.writeFile(path.join(DIST_DIR, 'client.css'), output, 'utf8');
  return Buffer.byteLength(output, 'utf8');
}

async function runBuild() {
  const presets = await synchronisierePluginManifest(ROOT_DIR);

  await fs.rm(DIST_DIR, { recursive: true, force: true });
  await fs.mkdir(DIST_DIR, { recursive: true });

  await Promise.all([
    build({
      entryPoints: [path.join(ROOT_DIR, 'src/client.tsx')],
      outfile: path.join(DIST_DIR, 'client.js'),
      bundle: true,
      format: 'esm',
      platform: 'browser',
      target: ['es2022'],
      jsx: 'automatic',
      sourcemap: false,
      minify: false,
      external: CORE_IMPORTMAP_EXTERNALS,
    }),
    build({
      entryPoints: [path.join(ROOT_DIR, 'src/server.ts')],
      outfile: path.join(DIST_DIR, 'server.js'),
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: ['node22'],
      sourcemap: false,
      minify: false,
      external: ['@sidelineos/plugin-sdk', 'pg'],
      loader: { '.sql': 'text' },
    }),
  ]);

  const [cssBytes, clientStat, serverStat] = await Promise.all([
    buildClientCss(),
    fs.stat(path.join(DIST_DIR, 'client.js')),
    fs.stat(path.join(DIST_DIR, 'server.js')),
  ]);

  console.log(
    `Build abgeschlossen: ${presets.length} Themes in plugin.json · dist/client.js (${clientStat.size} Bytes) · dist/client.css (${cssBytes} Bytes) · dist/server.js (${serverStat.size} Bytes)`
  );
}

runBuild().catch((err) => {
  console.error('Plugin-Build fehlgeschlagen:', err);
  process.exitCode = 1;
});
