import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { expectedKwh, monthRow, summary, lastMonths, parseMonth, parseKwh, guessProdMapping, daysIn } from '../../js/domain/production.js';
import { forSite, telHref } from '../../js/domain/contacts.js';
import { ensureDemoExtras } from '../../js/seed/extras.js';
import * as H from '../../js/domain/hierarchy.js';

test('production: expected from kWp × monthly yield × days; index, specific yield, PR only with irradiation', async () => {
  const { d, repo, admin, emp } = await fixture();
  const s = repo.all('positions').find((p) => p.code === 'SK01');
  const settings = repo.all('orgs')[0].settings;
  const kwp = H.kwp(repo, s.id);
  assert.equal(daysIn('2026-02'), 28); assert.equal(daysIn('2024-02'), 29);
  assert.equal(expectedKwh(repo, settings, s.id, '2026-06'), Math.round(kwp * 5.8 * 30));
  assert.equal(d.dispatch('production.record', { siteId: s.id, month: '2026-06', kwh: 300000 }, emp).error, 'forbidden');
  assert.equal(d.dispatch('production.record', { siteId: s.id, month: '2026-13', kwh: 1 }, admin).error, 'invalid_month');
  assert.equal(d.dispatch('production.record', { siteId: s.id, month: '2099-01', kwh: 1 }, admin).error, 'invalid_month', 'no future months');
  assert.equal(d.dispatch('production.record', { siteId: s.id, month: '2026-06', kwh: -5 }, admin).error, 'invalid_number');
  assert.equal(d.dispatch('production.record', { siteId: s.id, month: '2026-06', kwh: 380000 }, admin).ok, true);
  const now = '2026-12-07T12:00:00.000Z';
  let r = monthRow(repo, settings, s.id, '2026-06', now);
  assert.equal(r.kwh, 380000); assert.equal(r.pr, null, 'no PR without irradiation');
  assert.ok(Math.abs(r.index - 380000 / r.expected) < 1e-9);
  assert.ok(Math.abs(r.specific - 380000 / kwp) < 1e-9);
  d.dispatch('production.record', { siteId: s.id, month: '2026-06', kwh: 380000, irradiation: 200 }, admin);
  r = monthRow(repo, settings, s.id, '2026-06', now);
  assert.ok(Math.abs(r.pr - 380000 / (kwp * 200)) < 1e-9);
  const sum = summary(repo, settings, s.id, lastMonths('2026-12-07', 12), now);
  assert.equal(sum.months, 1, 'months without data are not zeros'); assert.equal(sum.kwh, 380000);
  assert.deepEqual(lastMonths('2026-02-10', 3), ['2025-12', '2026-01', '2026-02']);
});

test('production import: month formats, numbers with thousand separators, plant by code or name, header synonyms', async () => {
  const { d, repo, admin } = await fixture();
  assert.deepEqual(['2026-11', '2026-11-01', '11.2026', '01.11.2026', '2026/11', 'x'].map(parseMonth), ['2026-11', '2026-11', '2026-11', '2026-11', '2026-11', null]);
  assert.deepEqual(['250.123,5', '250,123.5', '1200', ''].map(parseKwh), [250123.5, 250123.5, 1200, null]);
  assert.deepEqual(guessProdMapping(['Plant Name', 'Statistical Period', 'PV Yield (kWh)', 'Global Irradiation (kWh/m²)']), { site: 0, month: 1, kwh: 2, irradiation: 3 });
  const r = d.dispatch('production.import', { fileName: 'portal.csv', rows: [{ site: 'SK01', month: '2026-10', kwh: 250000 }, { site: 'Битола – Жабени', month: '2026-10', kwh: 400000, irradiation: 120 }, { site: 'NOPE', month: '2026-10', kwh: 1 }, { site: 'SK01', month: 'bad', kwh: 1 }] }, admin);
  assert.deepEqual(r.result, { saved: 2, updated: 0, unknownSite: 1, invalid: 1 });
  assert.equal(repo.all('production').length, 2);
});

test('contacts: owner saves; phone or email required; per-plant lists put emergency first; demo extras added once', async () => {
  const { d, repo, admin, emp } = await fixture();
  const s = repo.all('positions').find((p) => p.code === 'SK01');
  assert.equal(d.dispatch('contact.save', { kind: 'insurer', name: 'X', phone: '+389 2 111 222' }, emp).error, 'forbidden');
  assert.equal(d.dispatch('contact.save', { kind: 'insurer', name: 'X' }, admin).error, 'contact_needs_phone');
  assert.equal(d.dispatch('contact.save', { kind: 'insurer', name: 'X', phone: 'abc' }, admin).error, 'contact_needs_phone');
  assert.equal(d.dispatch('contact.save', { kind: 'nope', name: 'X', phone: '+38970111222' }, admin).error, 'invalid_field');
  assert.equal(d.dispatch('contact.save', { kind: 'landowner', name: 'Петко', phone: '+389 70 111 222', siteIds: [s.id] }, admin).ok, true);
  assert.equal(d.dispatch('contact.save', { kind: 'emergency', name: 'ППС', phone: '193', emergency: true }, admin).ok, true);
  assert.deepEqual(forSite(repo, s.id).map((c) => c.name), ['ППС', 'Петко']);
  assert.equal(telHref('+389 70 111 222'), 'tel:+38970111222');
  // Demo extras: 12 months per plant with kWp, contacts; idempotent.
  const fresh = await fixture();
  assert.equal(ensureDemoExtras(fresh.repo, '2026-12-07'), true);
  assert.equal(ensureDemoExtras(fresh.repo, '2026-12-07'), false);
  const sites = fresh.repo.all('positions').filter((p) => p.kind === 'site').length;
  assert.equal(fresh.repo.all('production').length, sites * 12);
  assert.ok(fresh.repo.all('contacts').length >= 6 + sites * 2);
  assert.ok(fresh.repo.all('production').every((p) => p.month < '2026-12'));
});

test('plant map state: out of service, attention (limited, critical fault, or ≥2 % of kWp stopped), producing, idle', async () => {
  const { plantState } = await import('../../js/domain/plantMap.js');
  assert.equal(plantState({ status: 'out_of_service' }, 0, 0, 1000), 'down');
  assert.equal(plantState({ status: 'limited' }, 0, 0, 1000), 'warn');
  assert.equal(plantState({ status: 'operational' }, 0, 1, 1000), 'warn');
  assert.equal(plantState({ status: 'operational' }, 0.55, 0, 1000), 'ok', 'one dead panel does not flag the plant');
  assert.equal(plantState({ status: 'operational' }, 100, 0, 1000), 'warn');
  assert.equal(plantState({ status: 'commissioning' }, 0, 0, 1000), 'idle');
});

test('deadlines: recorded + documents + grouped warranties + equipment due dates; buckets; renew moves forward only', async () => {
  const { collect, bucket } = await import('../../js/domain/deadlines.js');
  const { d, repo, admin, emp } = await fixture();
  const today = '2026-12-07';
  assert.deepEqual(['2026-12-01', '2026-12-20', '2027-02-01', '2027-12-01'].map((x) => bucket(x, today)), ['overdue', 'd30', 'd90', 'later']);
  const s = repo.all('positions').find((p) => p.code === 'SK01');
  assert.equal(d.dispatch('deadline.save', { kind: 'insurance', title: 'Polisa', dueDate: '2026-12-20', siteId: s.id }, emp).error, 'forbidden');
  assert.equal(d.dispatch('deadline.save', { kind: 'insurance', title: 'Polisa', dueDate: '20.12.2026' }, admin).error, 'invalid_date');
  const r = d.dispatch('deadline.save', { kind: 'insurance', title: 'Polisa', dueDate: '2026-12-20', siteId: s.id }, admin);
  const list = collect(repo, admin, today);
  const mine = list.find((x) => x.source === 'deadline');
  assert.equal(mine.bucket, 'd30'); assert.equal(mine.site.id, s.id); assert.equal(mine.days, 13);
  // Warranties are grouped: far fewer rows than installed units with a warranty.
  const units = repo.all('equipment').filter((e) => e.warrantyEnd && e.lifecycle === 'installed' && e.warrantyEnd >= '2026-11-07').length;
  const war = list.filter((x) => x.source === 'warranty');
  assert.ok(war.length > 0 && war.length < units / 5, `${war.length} groups for ${units} units`);
  assert.equal(war.reduce((n, x) => n + x.count, 0), units);
  assert.ok(list.some((x) => x.source === 'equipment' && x.kind === 'calibrationDue'), 'meter calibration due dates');
  assert.ok(list.every((x, i) => i === 0 || list[i - 1].date <= x.date), 'sorted by date');
  // Renew: later date only; history kept.
  assert.equal(d.dispatch('deadline.renew', { id: r.result.id, dueDate: '2026-12-01' }, admin).error, 'renew_later');
  assert.equal(d.dispatch('deadline.renew', { id: r.result.id, dueDate: '2027-12-20' }, admin).ok, true);
  const rec = repo.get('deadlines', r.result.id);
  assert.equal(rec.dueDate, '2027-12-20'); assert.deepEqual(rec.history.map((h) => [h.from, h.to]), [['2026-12-20', '2027-12-20']]);
});
