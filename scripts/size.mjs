// Fails when the minified and gzipped library grows past the limit promised in the README.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { transform } from 'esbuild';

const LIMIT = 1300;
const source = readFileSync(new URL('../dist/index.js', import.meta.url), 'utf8');
const { code } = await transform(source, { minify: true, format: 'esm' });
const size = gzipSync(code, { level: 9 }).length;
console.log(`scrollock: ${size} bytes minified and gzipped (limit ${LIMIT})`);
if (size > LIMIT) process.exitCode = 1;
