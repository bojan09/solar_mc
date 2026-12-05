// V5: what a PDF's text says about the plant — codes and serial numbers that match the register, and serial-like
// values that do not (listed for review, never created). Works only on text the PDF really contains.
const SERIALISH = /^(?=.*\d)[A-Z0-9][A-Z0-9\-/]{5,39}$/;

export function scanText(repo, text) {
  const tokens = new Set(String(text || '').toUpperCase().split(/[^A-Z0-9\-/]+/).filter((x) => x.length >= 4));
  const posByCode = new Map(repo.all('positions').map((p) => [String(p.code).toUpperCase(), p]));
  const eqBySerial = new Map(repo.all('equipment').map((e) => [String(e.serial).toUpperCase(), e]));
  const eqByAsset = new Map(repo.all('equipment').filter((e) => e.assetCode).map((e) => [String(e.assetCode).toUpperCase(), e]));
  const positions = [], units = [], unknown = [];
  for (const tk of tokens) {
    if (posByCode.has(tk)) positions.push(posByCode.get(tk));
    else if (eqBySerial.has(tk)) units.push(eqBySerial.get(tk));
    else if (eqByAsset.has(tk)) units.push(eqByAsset.get(tk));
    else if (SERIALISH.test(tk) && !/^\d+$/.test(tk) && /[A-Z]/.test(tk)) unknown.push(tk);
  }
  const byCode = (a, b) => String(a.code || a.serial).localeCompare(String(b.code || b.serial), undefined, { numeric: true });
  return { positions: positions.sort(byCode), units: units.sort(byCode), unknown: unknown.sort().slice(0, 200) };
}
