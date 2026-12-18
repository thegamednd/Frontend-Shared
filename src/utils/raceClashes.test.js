import { describe, it, expect } from 'vitest';
import {
  raceSource, findRaceClashes, renamedReplacedRaces, charactersUsingRace, renameRace,
} from './raceClashes.js';

const packages = [{ shopItemId: 'p1', name: 'Races of The Game', raceIds: ['r-elf'] }];

describe('raceClashes', () => {
  it('findRaceClashes lists a realm race and a pack race with the same name', () => {
    const races = [
      { ID: 'x', RaceName: 'Elf', RealmID: 'realm1' },
      { ID: 'r-elf', RaceName: 'Elf' },
    ];
    expect(findRaceClashes(races, packages, 'RF')).toEqual([
      { name: 'Elf', sources: ['your race', 'Races of The Game'] },
    ]);
  });

  it('clash names ignore case and spaces', () => {
    const races = [
      { ID: 'a', RaceName: 'elf ', RealmID: 'realm1' },
      { ID: 'b', RaceName: 'Elf' },
    ];
    expect(findRaceClashes(races, [], 'RF')).toHaveLength(1);
  });

  it('disabled and replaced races do not clash', () => {
    const races = [
      { ID: 'h1', RaceName: 'Human', IsDisabled: true },
      { ID: 'h2', RaceName: 'Human' },
    ];
    expect(findRaceClashes(races, [], 'RF')).toEqual([]);
  });

  it('raceSource falls back to the system name', () => {
    expect(raceSource({ ID: 'q' }, packages, 'RF')).toBe('RF');
    expect(raceSource({ ID: 'q', RealmID: 'r', Replaces: 'r-elf' }, packages, 'RF')).toBe('Races of The Game');
  });

  it('renamedReplacedRaces finds a renamed Human', () => {
    const by = { RaceName: 'Human', PackageName: 'Races of The Game' };
    const out = renamedReplacedRaces([
      { RaceName: 'Men', IsDisabled: true, ReplacedBy: by },
      { RaceName: 'Human', IsDisabled: true, ReplacedBy: by },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].oldName).toBe('Men');
    expect(out[0].newName).toBe('Human');
    expect(out[0].packageName).toBe('Races of The Game');
    expect(renamedReplacedRaces([{ RaceName: 'Human', ReplacedBy: by }])).toEqual([]);
  });

  it('renameRace keeps order and does not duplicate', () => {
    expect(renameRace(['Elf', 'Men', 'Human'], 'Men', 'Human')).toEqual(['Elf', 'Human']);
    expect(renameRace(['Men', 'Elf'], 'men', 'Human')).toEqual(['Human', 'Elf']);
  });

  it('charactersUsingRace accepts the store\'s object map', () => {
    const out = charactersUsingRace({ a: { Races: ['Men'] }, b: { Races: ['Elf'] }, c: { Races: [{ name: 'Elf' }] } }, 'men');
    expect(out).toEqual([{ Races: ['Men'] }]);
    expect(charactersUsingRace([{ Races: [{ RaceName: 'Men' }] }], 'Men')).toHaveLength(1);
  });
});
