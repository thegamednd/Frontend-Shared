export function raceNameKey(name) {
  return String(name ?? '').trim().toLowerCase();
}

export function raceChoices(races, selected = []) {
  const selectedIds = new Set((selected || []).map(r => r.ID));
  return [...(races || [])]
    .filter(r => !r.IsDisabled || selectedIds.has(r.ID))
    .sort((a, b) => (a.RaceName || '').localeCompare(b.RaceName || ''));
}

export function pickRaceByName(races, name) {
  const key = raceNameKey(name);
  const matches = (races || []).filter(r => raceNameKey(r.RaceName) === key);
  return matches.find(r => !r.IsDisabled) || matches[0] || null;
}
