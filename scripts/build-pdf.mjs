import {copyFile, mkdir} from 'node:fs/promises';

// Serve the locked reader and worker from this origin. Demo-only builds
// can prepare the same assets without any account configuration.
const source = new URL('../node_modules/pdfjs-dist/', import.meta.url);
const target = new URL('../dist/pdfjs/', import.meta.url);
await mkdir(target, {recursive:true});
await copyFile(new URL('LICENSE', source), new URL('LICENSE', target));
for (const name of ['pdf.min.mjs','pdf.worker.min.mjs']) {
  await copyFile(new URL('legacy/build/' + name, source), new URL(name, target));
}
