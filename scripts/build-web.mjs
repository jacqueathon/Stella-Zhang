import {build} from 'esbuild';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

// The account build runs on a disposable copy of dist. Keep every source
// module intact, including the unbundled entry points used by local fixtures.
const root=resolve(process.argv[2] || 'dist');
await build({
  absWorkingDir:root, entryPoints:['account/account.mjs','app.mjs'],
  outdir:root, outbase:root, entryNames:'[dir]/[name].bundle', chunkNames:'shared-[hash]',
  outExtension:{'.js':'.mjs'}, format:'esm', target:'es2022',
  bundle:true, splitting:true, minify:true,
  external:['*/config.mjs','*/pdf.min.mjs']
});

for(const [page,entry] of [['account','/account/account'],['demo','app']]){
  const file=resolve(root,page,'index.html');
  let html=await readFile(file,'utf8');
  if(page==='account'&&!html.includes('data-dashboard-entry')){
    html=html.replace('</title>','</title><link rel="preload" as="script" href="/account/supabase.js" data-dashboard-entry="/app.bundle.mjs">');
  }
  await writeFile(file,html.replace(`src="${entry}.mjs"`,`src="${entry}.bundle.mjs"`));
}
