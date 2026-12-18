import { describe, it, expect } from 'vitest';
import { raceChoices, pickRaceByName, raceNameKey } from '@shared/utils/raceChoices';

const races = [
  { ID: 'a', RaceName: 'Elf' },
  { ID: 'b', RaceName: 'Human', IsDisabled: true },
];

describe('raceChoices', () => {
  it('hides disabled races', () => {
    expect(raceChoices(races).map(r => r.ID)).toEqual(['a']);
  });
  it('keeps a disabled race the character already has', () => {
    expect(raceChoices(races, [{ ID: 'b' }]).map(r => r.ID)).toEqual(['a', 'b']);
  });
});

describe('pickRaceByName', () => {
  const list = [
    { ID: 'free', RaceName: 'Human', IsDisabled: true },
    { ID: 'pack', RaceName: 'Human' },
  ];
  it('prefers the enabled race', () => {
    expect(pickRaceByName(list, 'Human').ID).toBe('pack');
    expect(pickRaceByName(list, 'human ').ID).toBe('pack');
  });
  it('matches the enabled race when the name differs in case and spacing', () => {
    expect(pickRaceByName([list[1], list[0]], '  HUMAN').ID).toBe('pack');
  });
  it('falls back to a disabled match, then null', () => {
    expect(pickRaceByName([list[0]], 'Human').ID).toBe('free');
    expect(pickRaceByName(list, 'Orc')).toBeNull();
  });
  it('raceNameKey trims and lowercases', () => {
    expect(raceNameKey(' Elf ')).toBe('elf');
    expect(raceNameKey(null)).toBe('');
  });
});
