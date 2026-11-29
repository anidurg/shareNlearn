import { mkdir, writeFile } from 'node:fs/promises';
await mkdir(new URL('./www/', import.meta.url), { recursive: true });
await writeFile(new URL('./www/index.html', import.meta.url), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Share &amp; Learn</title><h1>Share &amp; Learn</h1><p>iOS build smoke test. Account and sharing integration are not enabled yet.</p></html>');

// Development-only remote prototype. Never use this configuration for App Store distribution.
const configPath = new URL('./capacitor.config.json', import.meta.url);
const { readFile } = await import('node:fs/promises');
const config = JSON.parse(await readFile(configPath, 'utf8'));
if (process.env.IOS_REMOTE_PROTOTYPE === '1') {
  config.server = { url: 'https://share-n-learn.netlify.app', cleartext: false };
} else {
  delete config.server;
}
await writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
