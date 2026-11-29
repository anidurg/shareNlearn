import { mkdir, writeFile } from 'node:fs/promises';
await mkdir(new URL('./www/', import.meta.url), { recursive: true });
await writeFile(new URL('./www/index.html', import.meta.url), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Share &amp; Learn</title><h1>Share &amp; Learn</h1><p>iOS build smoke test. Account and sharing integration are not enabled yet.</p></html>');
