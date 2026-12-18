// Mirrors the races API's product classification (Lambdas/API-Races/src/services/paidRaces.ts,
// paidRaceAccess and rule B2) so Manage Races keeps the same races in its list that the API
// always shows. Keep the "free" test in step with paidRaces.ts.

const isFree = (p) => p?.GrantToNewAccounts === true || p?.IsSystemProduct === true;

const raceItems = (p) => (Array.isArray(p?.Items) ? p.Items : []).filter(i => i?.Type === 'Races');

const idsOf = (item) =>
  Array.isArray(item?.IDs) ? item.IDs.filter(id => typeof id === 'string' && id.length > 0) : [];

/**
 * Which template races the gaming system's products cover, from ALL of the system's products
 * (not only the ones the viewer has).
 * paid: listed by ID only in paid products; free: listed by ID in a free product;
 * allRaces: some product gives every race (a Races item with no IDs).
 */
export function raceCoverage(products) {
  const sold = new Set();
  const free = new Set();
  let allRaces = false;
  for (const product of products || []) {
    for (const item of raceItems(product)) {
      const ids = idsOf(item);
      if (!ids.length) allRaces = true;
      ids.forEach(id => (isFree(product) ? free : sold).add(id));
    }
  }
  const paid = new Set([...sold].filter(id => !free.has(id)));
  return { paid, free, allRaces };
}

/**
 * A race no product covers (on RF, the free Human). The API always shows these, so no
 * package filter may drop them. Systems that sell no race by ID have none.
 */
export function isUncoveredRace(race, coverage) {
  if (!coverage || coverage.paid.size === 0 || coverage.allRaces) return false;
  const id = race?.Replaces || race?.ID;
  return !coverage.paid.has(id) && !coverage.free.has(id);
}

/** Manage Races' list filter: allowed package races, the realm's own rows, and uncovered races. */
export function keepRaceInList(race, allowedRaceIds, coverage) {
  return (allowedRaceIds || []).includes(race.ID) || !!race.RealmID || isUncoveredRace(race, coverage);
}
