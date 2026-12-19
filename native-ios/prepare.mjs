import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cp, readFile, writeFile, rm, access } from 'node:fs/promises';
const dist = new URL('../dist/', import.meta.url);
const www = new URL('./www/', import.meta.url);
await access(new URL('index.html', dist));
await rm(www, { recursive: true, force: true });
await cp(dist, www, { recursive: true });
await rm(new URL('native-auth-check.html', www), {force:true});
// Bundle the native-only adapter using the already installed Vite/esbuild toolchain.
execFileSync(fileURLToPath(new URL('../node_modules/.bin/esbuild', import.meta.url)), [
  fileURLToPath(new URL('./native-http.ts', import.meta.url)),
  '--bundle', '--platform=browser', '--format=esm',
  '--outfile=' + fileURLToPath(new URL('./www/native-http.js', import.meta.url)),
], { stdio: 'inherit' });
const configPath = new URL('./capacitor.config.json', import.meta.url);
const config = JSON.parse(await readFile(configPath, 'utf8'));
delete config.server;
await writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
