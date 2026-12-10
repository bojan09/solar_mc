import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCoordinates, inMacedonia, directionsUrl } from '../../js/domain/geo.js';

test('coordinates from pasted text and map links', () => {
  const S = { lat: 41.7335, lng: 22.1948 };
  for (const s of ['41.7335, 22.1948', '41.7335 22.1948', '41,7335 22,1948', '41.7335;22.1948',
    'https://www.google.com/maps/@41.7335,22.1948,15z', 'https://maps.google.com/?q=41.7335,22.1948',
    'https://www.google.com/maps/place/X/@41.70,22.10,14z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d41.7335!4d22.1948',
    'https://www.openstreetmap.org/?mlat=41.7335&mlon=22.1948#map=16/41.7/22.1', 'https://www.openstreetmap.org/#map=16/41.7335/22.1948',
    'https://maps.apple.com/?ll=41.7335,22.1948', 'geo:41.7335,22.1948']) assert.deepEqual(parseCoordinates(s), S, s);
  const d = parseCoordinates(`41°44'00.6"N 22°11'41.3"E`);
  assert.ok(Math.abs(d.lat - 41.73350) < 1e-4 && Math.abs(d.lng - 22.19481) < 1e-4);
  assert.deepEqual(parseCoordinates(`22°11'41.3"E 41°44'00.6"N`), d, 'order does not matter');
  for (const bad of ['', 'Штип', '91, 22', '41.7', '0, 0']) assert.equal(parseCoordinates(bad), null, bad);
  assert.equal(inMacedonia(S), true); assert.equal(inMacedonia({ lat: 48.2, lng: 16.4 }), false);
  assert.equal(directionsUrl(S), 'https://www.google.com/maps/dir/?api=1&destination=41.7335,22.1948');
});
