import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePost} from '../dist/newsroom/markdown.mjs';
import {readFileSync} from 'node:fs';
test('pasted Markdown renders headings, lists and continued lines',()=>{
 const article=parsePost('**Update**\r\n\r\nIntro\n### 1. Research\n- **One**\\\n  Next line\n- Two\n\n> Note');
 assert.equal(article.title,'Update');
 assert.deepEqual(article.sections,['Research']);
 assert.match(article.html,/<li><strong>One<\/strong> Next line<\/li><li>Two<\/li><\/ul>/);
 assert.match(article.html,/<blockquote>Note<\/blockquote>/);
});
test('never embed untrusted HTML, remote images or links',()=>{
 const source='# Head\n## <script>\n- **<img src=x onerror=y>**\n\n[bad](javascript:x)\n> <iframe>';
 const {html}=parsePost(source);
 assert.doesNotMatch(html,/<(?:script|img|iframe|a\b)/);
 assert.match(html,/&lt;img/);
});
test('the authenticated entry path clears content on account change',()=>{
 const account=readFileSync(new URL('../dist/account/account.mjs',import.meta.url),'utf8');
 assert.match(account,/requestedView === 'newsroom'/);
 assert.match(account,/ticket === generation/);
 assert.match(account,/byId\('app'\).replaceChildren/);
});

import {artwork,assignStyles,pack,unpack,styles} from '../dist/newsroom/covers.mjs';

test('cover choices round trip and arbitrary markup stays text',()=>{
 const text='# Example\n\nTest';
 for(const style of Object.keys(styles)){
   assert.deepEqual(unpack(pack(text,style)),{text,style});
 }
 assert.equal(pack(text,'auto'),text);
 const hostile='<!-- cover:constructor -->\n<img src=x>';
 assert.equal(unpack(hostile).text,hostile);
 assert.doesNotMatch(artwork(hostile,'constructor',hostile).svg,/<img|constructor/);
});

test('six distinct automatic covers and drafts do not change member art',()=>{
 const posts=Array.from({length:6},(_,slug)=>({slug,visible:true,body:'# Example'}));
 const choices=assignStyles(posts);
 assert.equal(new Set(posts.map(p=>choices.get(p.slug))).size,6);
 const mixed=assignStyles([...posts,{slug:99,visible:false,body:pack('Draft','chip')}]);
 for(const p of posts)assert.equal(choices.get(p.slug),mixed.get(p.slug));
 assert.equal(mixed.get(99),'chip');
 assert.notEqual(artwork('Title','chip','a').svg,artwork('Title','chip','b').svg);
});
