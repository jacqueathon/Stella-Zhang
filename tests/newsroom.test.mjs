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
