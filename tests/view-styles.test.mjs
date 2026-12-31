import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ensureStyleStyles} from '../dist/career-style-view.mjs';
import {ensureCompanyStyles} from '../dist/company-view.mjs';
import {ensureDossierStyles} from '../dist/event-dossier-view.mjs';
import {ensureLensStyles} from '../dist/network-lenses-view.mjs';
import {ensureProgressStyles} from '../dist/progress-view.mjs';
import {ensureTodoStyles} from '../dist/todo-list.mjs';

test('opening views again loads each stylesheet and registers To-do listeners only once per document', () => {
  const views = [ensureStyleStyles, ensureCompanyStyles, ensureDossierStyles, ensureLensStyles, ensureProgressStyles, ensureTodoStyles];
  const names = ['career-style', 'company-package', 'event-dossier', 'network-lenses', 'progress-view', 'todo-list'];
  for (const ensure of views) ensure({});
  for (let profile = 0; profile < 2; profile++) {
    const links = [], events = [];
    const doc = {
      head: {append: link => links.push(link)},
      getElementById: id => links.find(link => link.id === id),
      createElement: tag => ({tag}),
      addEventListener: type => events.push(type)
    };
    for (const ensure of [...views, ...views]) ensure(doc);
    assert.deepEqual(links.map(link => link.href), names.map(name => `/${name}.css`));
    assert.deepEqual(links.map(link => link.id), ['career-style-style', 'company-package-style', 'event-dossier-style', 'network-lenses-style', 'progress-style', 'todo-style']);
    assert.ok(links.every(link => link.tag === 'link' && link.rel === 'stylesheet'));
    assert.deepEqual(events, ['click', 'keydown']);
  }
});
