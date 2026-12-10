// V5.3 coordinates from what people paste: "41.7335, 22.1948", "41.7335 22.1948", degrees-minutes-seconds
// (41°44'00.6"N 22°11'41.3"E), and map links (Google Maps @lat,lng / q=lat,lng / !3d…!4d…, OpenStreetMap mlat/mlon or
// #map=z/lat/lng, Apple Maps ll=, geo:lat,lng). Returns { lat, lng } rounded to 6 decimals (≈ 0.1 m), or null.
const OK = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
const round = (v) => Math.round(v * 1e6) / 1e6;
const pair = (a, b) => { const lat = Number(a); const lng = Number(b); return OK(lat, lng) ? { lat: round(lat), lng: round(lng) } : null; };

function dms(s) {
  const re = /(\d{1,3})\s*[°º]\s*(?:(\d{1,2})\s*['′’]\s*)?(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:["″”]|'')\s*)?([NSEWСЈИЗ])/gi;
  const parts = [...s.matchAll(re)];
  if (parts.length !== 2) return null;
  const val = (m) => { const v = Number(m[1]) + Number(m[2] || 0) / 60 + Number(String(m[3] || 0).replace(',', '.')) / 3600; return /[SWЈЗ]/i.test(m[4]) ? -v : v; };
  const [a, b] = parts;
  const aLat = /[NSСЈ]/i.test(a[4]);
  return aLat ? pair(val(a), val(b)) : pair(val(b), val(a));
}

export function parseCoordinates(input) {
  const s = String(input ?? '').trim();
  if (!s) return null;
  let m;
  if ((m = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(s))) return pair(m[1], m[2]); // Google place link (exact pin)
  if ((m = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(s))) return pair(m[1], m[2]); // Google @lat,lng
  if ((m = /[?&](?:q|query|ll|destination|daddr)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i.exec(s))) return pair(m[1], m[2]);
  if ((m = /mlat=(-?\d+(?:\.\d+)?).*?mlon=(-?\d+(?:\.\d+)?)/i.exec(s))) return pair(m[1], m[2]); // OpenStreetMap marker
  if ((m = /#map=\d+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/.exec(s))) return pair(m[1], m[2]); // OpenStreetMap view
  if ((m = /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i.exec(s))) return pair(m[1], m[2]);
  if (/[°º]/.test(s)) return dms(s);
  if ((m = /^\s*(-?\d{1,3}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)\s*$/.exec(s))) {
    // "41,7335 22,1948" (decimal commas) or "41.7335, 22.1948"
    return pair(m[1].replace(',', '.'), m[2].replace(',', '.'));
  }
  return null;
}

// Rough box around North Macedonia: a soft warning only (a company may have plants elsewhere).
export const inMacedonia = ({ lat, lng }) => lat >= 40.8 && lat <= 42.4 && lng >= 20.4 && lng <= 23.1;
export const directionsUrl = ({ lat, lng }) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
