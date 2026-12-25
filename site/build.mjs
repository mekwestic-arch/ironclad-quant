// site/src -> dist/: one index.html with everything inside, plus icons, a font for Windows and a version file.
import fs from 'node:fs'; import path from 'node:path'; import { build, transform } from 'esbuild';
const here = path.dirname(new URL(import.meta.url).pathname), out = path.join(here, '..', 'dist'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
const js = (await build({ entryPoints: [path.join(here, 'src/app.jsx')], bundle: true, minify: !process.argv.includes('--dev'), write: false, format: 'iife', target: ['safari15', 'chrome100', 'firefox100'], jsx: 'automatic', jsxImportSource: 'preact', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none', logLevel: 'warning' })).outputFiles[0].text;
const css = (await transform(fs.readFileSync(path.join(here, 'src/styles.css'), 'utf8').replace('__FONT__', './assets/inter.woff2'), { loader: 'css', minify: true, target: ['safari15', 'chrome100', 'firefox100'] })).code;
const version = fs.readFileSync(path.join(here, 'src/store.js'), 'utf8').match(/VERSION = '([^']+)'/)[1];
const html = fs.readFileSync(path.join(here, 'index.template.html'), 'utf8').replace('/*__CSS__*/', () => css.trim()).replace('/*__JS__*/', () => js.trim().replace(/<\/script/gi, '<\\/script'));
fs.writeFileSync(path.join(out, 'index.html'), html); fs.writeFileSync(path.join(out, 'app.json'), JSON.stringify({ v: version }));
fs.copyFileSync(path.join(here, '../node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2'), path.join(out, 'assets/inter.woff2')); for (const f of fs.readdirSync(path.join(here, 'public'))) fs.copyFileSync(path.join(here, 'public', f), path.join(out, f));
console.log(`v${version}: index.html ${(html.length / 1024).toFixed(0)} KB (script ${(js.length / 1024).toFixed(0)} KB, styles ${(css.length / 1024).toFixed(0)} KB)`);
