import { raceNameKey } from './raceChoices.js';

function entryName(entry) {
  if (typeof entry === 'string') return entry;
  if (entry && typeof entry === 'object') return entry.RaceName ?? entry.name ?? null;
  return null;
}

export function raceSource(race, packages, systemName) {
  if (race.RealmID && !race.Replaces) return 'your race';
  const id = race.Replaces || race.ID;
  const pkg = (packages || []).find(p => Array.isArray(p.raceIds) && p.raceIds.includes(id));
  return pkg ? pkg.name : systemName;
}

export function findRaceClashes(races, packages, systemName) {
  const groups = new Map();
  for (const race of races || []) {
    if (race.IsDisabled) continue;
    const key = raceNameKey(race.RaceName);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(race);
  }
  return [...groups.values()]
    .filter(group => group.length >= 2)
    .map(group => ({
      name: group[0].RaceName,
      sources: group.map(r => raceSource(r, packages, systemName)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function renamedReplacedRaces(races) {
  return (races || [])
    .filter(r => r.ReplacedBy && raceNameKey(r.RaceName) !== raceNameKey(r.ReplacedBy.RaceName))
    .map(race => ({
      race,
      oldName: race.RaceName,
      newName: race.ReplacedBy.RaceName,
      packageName: race.ReplacedBy.PackageName,
    }));
}

export function charactersUsingRace(characters, name) {
  const list = Array.isArray(characters) ? characters : Object.values(characters || {});
  const key = raceNameKey(name);
  return list.filter(c =>
    Array.isArray(c?.Races) && c.Races.some(e => {
      const n = entryName(e);
      return n !== null && raceNameKey(n) === key;
    }));
}

export function renameRace(list, oldName, newName) {
  const oldKey = raceNameKey(oldName);
  const newKey = raceNameKey(newName);
  const seen = new Set();
  const out = [];
  for (const entry of list || []) {
    const n = entryName(entry);
    const isOld = n !== null && raceNameKey(n) === oldKey;
    const next = isOld ? newName : entry;
    const nextName = isOld ? newName : n;
    if (nextName !== null) {
      const k = isOld ? newKey : raceNameKey(nextName);
      if (seen.has(k)) continue;
      seen.add(k);
    }
    out.push(next);
  }
  return out;
}
