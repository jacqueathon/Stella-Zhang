import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir, mkdtemp, cp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

test('the account build bundles both entry points and keeps large readers on demand',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'hs-web-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const source=new URL('../dist/',import.meta.url);
  await cp(source,dir,{recursive:true});
  const read=file=>readFile(join(dir,file),'utf8');
  const original=await read('app.mjs');
  const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url)));
  assert.match(pkg.scripts['build:account'],/build-web\.mjs/);
  const build=spawnSync(process.execPath,['scripts/build-web.mjs',dir],{encoding:'utf8'});
  assert.equal(build.status,0,build.stderr);
  assert.equal(await read('app.mjs'),original);
  const account=await read('account/index.html');
  assert.match(account,/rel="preload"[^>]*supabase\.js/);
  assert.match(account,/src="\/account\/account\.bundle\.mjs"/);
  assert.match(await read('demo/index.html'),/src="app\.bundle\.mjs"/);
  const entry=await read('account/account.bundle.mjs');
  assert.match(entry,/import\("\.\.\/app\.bundle\.mjs"\)/);
  assert.match(entry,/\.\/config\.mjs/);
  // Upload and restore can share the reader. The engine itself must stay lazy.
  const files=(await readdir(dir)).filter(f=>f==='app.bundle.mjs'||/^shared-.*\.mjs$/.test(f));
  const code=await Promise.all(files.map(read));
  assert.ok(code.some(js=>js.includes('import("./pdfjs/pdf.min.mjs")')));
  assert.ok(!code.some(js=>js.includes('from"./pdfjs/pdf.min.mjs"')));
});
