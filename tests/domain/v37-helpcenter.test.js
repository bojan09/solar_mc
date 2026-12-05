import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { qaItems, highlight, tokens, excerpt } from '../../js/domain/kbSearch.js';
import { manualId } from '../../js/seed/knowledge.js';

const asUser = (repo, role) => repo.all('users').find((u) => u.role === role && u.active);

test('Q&A items: one per question heading, only FAQ and troubleshooting, role-limited, searchable in both languages', async () => {
  const { repo } = await fixture();
  const tech = asUser(repo, 'technician'), viewer = asUser(repo, 'viewer'), owner = asUser(repo, 'admin');
  const faqTech = qaItems(repo, tech, false, 'en', '', ['faq']);
  assert.equal(faqTech.filter((x) => x.a.id === manualId('faq-technician')).length, 4, 'four questions in the technician FAQ');
  assert.ok(faqTech.every((x) => x.q && x.answer));
  assert.ok(!faqTech.some((x) => x.a.id === manualId('faq-viewer')), 'viewer FAQ not shown to technician');
  assert.ok(qaItems(repo, viewer, false, 'en', '', ['faq']).some((x) => x.a.id === manualId('faq-viewer')));
  assert.ok(qaItems(repo, tech, false, 'en', '', ['troubleshooting']).some((x) => x.a.id === manualId('trouble-signin')));
  assert.ok(!qaItems(repo, tech, false, 'en', '', ['troubleshooting']).some((x) => x.a.id === manualId('owner-trouble')));
  assert.ok(qaItems(repo, owner, false, 'en', '', ['troubleshooting']).some((x) => x.a.id === manualId('owner-trouble')));
  assert.ok(qaItems(repo, tech, false, 'en', 'attachment').some((x) => /attachment/i.test(x.q)));
  assert.ok(qaItems(repo, tech, false, 'mk', 'прилог').length >= 1);
  assert.deepEqual(qaItems(repo, tech, false, 'en', 'zzzzqq'), []);
});

test('highlight escapes everything and marks only matches', () => {
  assert.equal(highlight('Fault <b>report</b>', 'fault'), '<mark>Fault</mark> &lt;b&gt;report&lt;/b&gt;');
  assert.equal(highlight('Дефект на инвертер', 'дефект инвертер'), '<mark>Дефект</mark> на <mark>инвертер</mark>');
  assert.equal(highlight('<script>', ''), '&lt;script&gt;');
  assert.equal(highlight('a "qq" & b', 'qq'), 'a &quot;<mark>qq</mark>&quot; &amp; b');
  assert.deepEqual(tokens('Work-order, „дефект“!'), ['work-order', 'дефект']);
  assert.ok(excerpt('x '.repeat(200) + 'needle here', 'needle').includes('needle'));
});
