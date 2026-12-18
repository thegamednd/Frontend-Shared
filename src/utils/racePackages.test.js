import { describe, it, expect } from 'vitest';
import { raceCoverage, isUncoveredRace, keepRaceInList } from '@shared/utils/racePackages';

const kept = (races, allowed, coverage) => races.filter(r => keepRaceInList(r, allowed, coverage)).map(r => r.ID);

describe('raceCoverage', () => {
  it('sorts race IDs into paid and free like the races API', () => {
    const c = raceCoverage([
      { ID: 'ess', GrantToNewAccounts: true, IsSystemProduct: true, Items: [{ Type: 'Races', IDs: ['human'] }] },
      { ID: 'sys', IsSystemProduct: true, Items: [{ Type: 'Races', IDs: ['dwarf'] }] },
      { ID: 'pack', Price: 3.99, Items: [{ Type: 'Races', IDs: ['human', 'elf'] }, { Type: 'Spells', IDs: ['x'] }] },
    ]);
    expect([...c.paid]).toEqual(['elf']);
    expect([...c.free].sort()).toEqual(['dwarf', 'human']);
    expect(c.allRaces).toBe(false);
  });

  it('notes a product that gives every race', () => {
    expect(raceCoverage([{ ID: 'all', Items: [{ Type: 'Races', IDs: [] }] }]).allRaces).toBe(true);
    expect(raceCoverage([{ ID: 'all', Items: [{ Type: 'Races' }] }]).allRaces).toBe(true);
  });

  it('copes with no products', () => {
    const c = raceCoverage(undefined);
    expect(c.paid.size).toBe(0);
    expect(isUncoveredRace({ ID: 'human' }, c)).toBe(false);
  });
});

describe('keepRaceInList', () => {
  // The Game: a free product lists Human by ID, a paid product gives every race.
  const theGame = raceCoverage([
    { ID: 'ess', GrantToNewAccounts: true, IsSystemProduct: true, Items: [{ Type: 'Races', IDs: ['human'] }] },
    { ID: 'complete', Price: 20, Items: [{ Type: 'Races', IDs: [] }] },
  ]);
  const gameRaces = [{ ID: 'human' }, { ID: 'elf' }, { ID: 'dwarf' }, { ID: 'mine', RealmID: 'r1' }];

  it('leaves The Game list as it is today', () => {
    expect(kept(gameRaces, ['human'], theGame)).toEqual(['human', 'mine']);
    expect(kept(gameRaces, [], theGame)).toEqual(['mine']);
    expect(gameRaces.some(r => isUncoveredRace(r, theGame))).toBe(false);
  });

  it('leaves a D&D-like list (free races only) as it is today', () => {
    const dnd = raceCoverage([{ ID: 'ess5', GrantToNewAccounts: true, IsSystemProduct: true, Items: [{ Type: 'Races', IDs: ['human', 'elf'] }] }]);
    expect(kept(gameRaces, ['human', 'elf'], dnd)).toEqual(['human', 'elf', 'mine']);
    expect(kept(gameRaces, [], dnd)).toEqual(['mine']);
  });

  it('leaves the list as it is today with no products', () => {
    expect(kept(gameRaces, ['human'], raceCoverage([]))).toEqual(['human', 'mine']);
    expect(kept(gameRaces, ['human'], null)).toEqual(['human', 'mine']);
  });

  // RF: only the paid pack lists races, by ID; the free Human is in no product.
  const rf = raceCoverage([
    { ID: 'essentials', GrantToNewAccounts: true, IsSystemProduct: true, Items: [] },
    { ID: 'pack', Name: 'Races of The Game', Price: 3.99, Items: [{ Type: 'Races', IDs: ['p-human', 'p-elf'] }] },
  ]);
  const rfRaces = [
    { ID: 'free-human', RaceName: 'Human', IsDisabled: true, ReplacedBy: { RaceName: 'Human' } },
    { ID: 'p-human', RaceName: 'Human' },
    { ID: 'p-elf', RaceName: 'Elf' },
    { ID: 'mine', RaceName: 'Goblin', RealmID: 'r1' },
  ];

  it('keeps the free Human with the pack on', () => {
    expect(kept(rfRaces, ['p-human', 'p-elf'], rf)).toEqual(['free-human', 'p-human', 'p-elf', 'mine']);
  });

  it('keeps the free Human with the pack off', () => {
    expect(kept([{ ID: 'free-human', RaceName: 'Human' }], [], rf)).toEqual(['free-human']);
  });

  it('judges an override by the template it replaces', () => {
    expect(isUncoveredRace({ ID: 'o1', Replaces: 'free-human', RealmID: 'r1' }, rf)).toBe(true);
    expect(isUncoveredRace({ ID: 'o2', Replaces: 'p-elf', RealmID: 'r1' }, rf)).toBe(false);
  });

  it('still drops a pack race the realm has switched off', () => {
    expect(kept(rfRaces, [], rf)).toEqual(['free-human', 'mine']);
  });

  it('covers every race when some product gives all races', () => {
    const mixed = raceCoverage([
      { ID: 'pack', Items: [{ Type: 'Races', IDs: ['p-human'] }] },
      { ID: 'all', Items: [{ Type: 'Races', IDs: [] }] },
    ]);
    expect(isUncoveredRace({ ID: 'free-human' }, mixed)).toBe(false);
  });
});
