// Quantity is always derived from the movement ledger (receive +, issue −, adjust ±).
export const partQty = (repo, partId) => repo.where('stockMovements', (m) => m.partId === partId).reduce((s, m) => s + m.qty, 0);
export const isLowStock = (repo, part) => partQty(repo, part.id) <= part.minQty;
