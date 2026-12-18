// Race chosen when adding a person or a founder, and a house's list of players who get no yearly letter about it.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

vi.mock('@shared/utils/api', () => ({
    default: { get: vi.fn(async () => ({ data: { data: {} } })), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
vi.mock('@shared/stores/realm', () => ({
    useRealmStore: () => ({ activeRealm: { DateSuffix: { Abbr: 'SF' }, Date: { y: 250 } } }),
}));
vi.mock('@shared/stores/user', () => ({ useUserStore: () => ({ isDM: true, isAdmin: false }) }));
vi.mock('@shared/stores/character', () => ({
    useCharacterStore: () => ({
        fetchCharacters: vi.fn(),
        characters: { c1: { CharacterID: 'c1', Name: 'Ayla', Races: ['Elf'] }, c2: { CharacterID: 'c2', Name: 'Bo', Races: [{ name: 'Dwarf' }] } },
    }),
}));

import PersonEditDialog from '../PersonEditDialog.vue';
import HouseEditDialog from '../HouseEditDialog.vue';
import { useDynastiesStore } from '@shared/stores/dynasties';

const stubs = { 'router-link': { props: ['to'], template: '<a><slot /></a>' } };

beforeEach(() => {
    setActivePinia(createPinia());
    HTMLDialogElement.prototype.showModal = vi.fn(function showModal() { this.open = true; });
    HTMLDialogElement.prototype.close = vi.fn(function close() { this.open = false; });
});

async function personForm(options) {
    const store = useDynastiesStore();
    store.houses = [{ id: 'h1', name: 'Mori', livingCount: 1 }];
    store.savePerson = vi.fn(async (p) => ({ id: 'p9', ...p }));
    store.fetchHouses = vi.fn();
    const w = mount(PersonEditDialog, { attachTo: document.body, global: { stubs } });
    w.vm.open(options);
    await flushPromises();
    const save = async () => {
        await w.find('form').trigger('submit');
        await flushPromises();
    };
    return { w, save, sent: () => store.savePerson.mock.calls.at(-1)?.[0], store };
}
const raceInputs = (w) => w.findAll('.ancestry-row input[type="text"]');
const shareInputs = (w) => w.findAll('.ancestry-row input[type="number"]');

describe('PersonEditDialog: race', () => {
    it('comes before the dates', async () => {
        const { w } = await personForm({ defaults: { houseId: 'h1' } });
        const legends = w.findAll('legend').map((l) => l.text());
        expect(legends.indexOf('Race')).toBeGreaterThan(-1);
        expect(legends.indexOf('Race')).toBeLessThan(legends.indexOf('Dates'));
    });

    it('a new person opens with one empty race; left untouched it saves no race', async () => {
        const { w, save, sent } = await personForm({ defaults: { houseId: 'h1' } });
        expect(raceInputs(w)).toHaveLength(1);
        expect(raceInputs(w)[0].element.value).toBe('');
        await w.find('input[id$="-name"]').setValue('Ayla');
        await w.find('input[id$="-born"]').setValue('230');
        await save();
        expect(sent().ancestry).toBeNull();
    });

    it('picking the only race makes it all of them', async () => {
        const { w, save, sent } = await personForm({ defaults: { houseId: 'h1' } });
        await w.find('input[id$="-name"]').setValue('Ayla');
        await w.find('input[id$="-born"]').setValue('230');
        await raceInputs(w)[0].setValue('Elf');
        await raceInputs(w)[0].trigger('change');
        expect(shareInputs(w)[0].element.value).toBe('100');
        await save();
        expect(sent().ancestry).toEqual({ Elf: 100 });
    });

    it('keeps a share already typed, and fills nothing once there are two races', async () => {
        const { w } = await personForm({ defaults: { houseId: 'h1' } });
        await shareInputs(w)[0].setValue('60');
        await raceInputs(w)[0].setValue('Elf');
        await raceInputs(w)[0].trigger('change');
        expect(shareInputs(w)[0].element.value).toBe('60');
        await w.findAll('button').find((b) => b.text().includes('Add a race')).trigger('click');
        await raceInputs(w)[1].setValue('Human');
        await raceInputs(w)[1].trigger('change');
        expect(shareInputs(w)[1].element.value).toBe('');
    });

    it("suggests the races of the realm's characters", async () => {
        const { w } = await personForm({ defaults: { houseId: 'h1' } });
        const options = w.findAll('datalist option').map((o) => o.attributes('value'));
        expect(options).toEqual(expect.arrayContaining(['Dwarf', 'Elf']));
    });

    it("shows a stored mix as it is, with no extra row", async () => {
        const { w } = await personForm({ person: { id: 'p1', name: 'Edda', houseId: 'h1', gender: 'female', born: 212, ancestry: { Elf: 75, Human: 25 } } });
        expect(raceInputs(w).map((i) => i.element.value)).toEqual(['Elf', 'Human']);
    });

    it("with a linked character and no race entered, says the character's races are used", async () => {
        const { w } = await personForm({ person: { id: 'p1', name: 'Edda', houseId: 'h1', gender: 'female', born: 212, characterId: 'c1' } });
        expect(raceInputs(w)).toHaveLength(1);
        expect(w.text()).toContain("Leave this empty to take the character's races.");
    });
});

async function houseForm(house = null, players = [], fails = false) {
    const store = useDynastiesStore();
    store.saveHouse = vi.fn(async (h) => ({ id: h.id || 'h1', ...h }));
    store.savePerson = vi.fn(async (p) => ({ id: 'p9', ...p }));
    store.fetchLetters = vi.fn(async () => {
        if (fails) throw new Error('nope');
        store.letters.players = players;
    });
    const w = mount(HouseEditDialog, { global: { stubs } });
    w.vm.open(house);
    await flushPromises();
    const save = async () => {
        await w.find('form').trigger('submit');
        await flushPromises();
    };
    return { w, store, save, sent: () => store.saveHouse.mock.calls.at(-1)?.[0] };
}

describe('HouseEditDialog: founder race', () => {
    it('a new founder can be given a race, saved as all of them', async () => {
        const { w, store, save } = await houseForm();
        expect(w.find('#hf-founder-race').exists()).toBe(false);
        await w.find('#hf-name').setValue('Mori');
        await w.find('input[value="new"]').setValue(true);
        await w.find('#hf-founder').setValue('Mori Haruhisa');
        await w.find('#hf-founder-born').setValue('200');
        await w.find('#hf-founder-race').setValue('Elf');
        await save();
        expect(store.savePerson.mock.calls[0][0]).toMatchObject({ name: 'Mori Haruhisa', born: 200, ancestry: { Elf: 100 } });
    });

    it('a founder with no race given is saved without one', async () => {
        const { w, store, save } = await houseForm();
        await w.find('#hf-name').setValue('Mori');
        await w.find('input[value="new"]').setValue(true);
        await w.find('#hf-founder').setValue('Mori Haruhisa');
        await w.find('#hf-founder-born').setValue('200');
        await save();
        expect(store.savePerson.mock.calls[0][0]).not.toHaveProperty('ancestry');
    });

    it('a founder from a character takes their races, so is offered none', async () => {
        const { w } = await houseForm();
        await w.find('input[value="character"]').setValue(true);
        expect(w.find('#hf-founder-race').exists()).toBe(false);
    });
});

describe('HouseEditDialog: no yearly letters', () => {
    const players = [{ userId: 'uA', name: 'Ann', on: true }, { userId: 'uB', name: 'Bo', on: false }];
    const mori = { id: 'h1', name: 'Mori', noLetters: ['uA', 'gone'] };

    it("lists the realm's players, ticked when they get no letter about the house", async () => {
        const { w } = await houseForm(mori, players);
        expect(w.find('input[data-no-letters="uA"]').element.checked).toBe(true);
        expect(w.find('input[data-no-letters="uB"]').element.checked).toBe(false);
        expect(w.text()).toContain('Ann');
    });

    it('sends the ticked players, and keeps anyone on the list who is no longer a player', async () => {
        const { w, save, sent } = await houseForm(mori, players);
        await w.find('input[data-no-letters="uA"]').setValue(false);
        await w.find('input[data-no-letters="uB"]').setValue(true);
        await save();
        expect([...sent().noLetters].sort()).toEqual(['gone', 'uB']);
    });

    it('sends an empty list when every tick is cleared', async () => {
        const { w, save, sent } = await houseForm({ id: 'h1', name: 'Mori', noLetters: ['uA'] }, players);
        await w.find('input[data-no-letters="uA"]').setValue(false);
        await save();
        expect(sent().noLetters).toEqual([]);
    });

    it('is hidden, and leaves the list alone, when the players cannot be loaded or there are none', async () => {
        for (const [list, fails] of [[[], false], [players, true]]) {
            const { w, save, sent } = await houseForm(mori, list, fails);
            expect(w.find('[data-no-letters]').exists()).toBe(false);
            await save();
            expect(sent()).not.toHaveProperty('noLetters');
        }
    });

    it('is not offered when adding a house', async () => {
        const { w, store } = await houseForm(null, players);
        expect(w.find('[data-no-letters]').exists()).toBe(false);
        expect(store.fetchLetters).not.toHaveBeenCalled();
    });
});
