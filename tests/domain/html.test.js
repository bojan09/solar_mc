import test from 'node:test';
import assert from 'node:assert/strict';
import { html, raw, esc } from '../../js/ui/html.js';

test('escapes interpolations in text and attributes', () => {
  const s = String(html`<p title="${'"x"'}">${'<b>&'}</p>`);
  assert.equal(s, '<p title="&quot;x&quot;">&lt;b&gt;&amp;</p>');
});

test('nested html and raw are not re-escaped; arrays join; null/false render empty', () => {
  const inner = html`<i>${'a'}</i>`;
  assert.equal(String(html`${inner}${raw('<br>')}${[1, 2]}${null}${false}${0}`), '<i>a</i><br>120');
});

test('esc handles quotes', () => {
  assert.equal(esc(`'"`), '&#39;&quot;');
});
