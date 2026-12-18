import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const apiGet = vi.fn(async () => ({ data: {} }));
vi.mock('@shared/utils/api', () => ({ default: { get: (...a) => apiGet(...a), put: vi.fn() } }));
const notifySuccess = vi.fn();
const notifyError = vi.fn();
vi.mock('@shared/composables/useNotifications', () => ({ useNotifications: () => ({ notifySuccess, notifyError }) }));
vi.mock('@shared/components/gamingSystem/RacesCRUD.vue', () => ({ default: { template: '<div />' } }));

import ManageRaces from './ManageRaces.vue';
import { useRealmStore } from '@shared/stores/realm';
import { useRacesStore } from '@shared/stores/races';
import { useCharacterStore } from '@shared/stores/character';

async function setup({ editor = true, races, characters = {} }) {
    const pinia = createPinia(); setActivePinia(pinia);
    const realmStore = useRealmStore();
    realmStore.activeRealmId = 'r1';
    realmStore.realms = { r1: { RealmID: 'r1', HumanLifespan: 80 } };
    Object.defineProperty(realmStore, 'isOwner', { get: () => editor, configurable: true });
    Object.defineProperty(realmStore, 'isRealmDM', { get: () => false, configurable: true });
    const racesStore = useRacesStore();
    racesStore.races = Object.fromEntries(races.map(r => [r.ID, r]));
    racesStore.currentRealmId = 'r1';
    racesStore.raceListsByRealm = { r1: races.map(r => r.ID) };
    const characterStore = useCharacterStore();
    characterStore.characters = characters;
    const load = vi.spyOn(characterStore, 'loadCharactersForActiveRealm').mockResolvedValue();
    const update = vi.spyOn(characterStore, 'updateCharacter').mockResolvedValue({});
    const wrapper = mount(ManageRaces, { global: { plugins: [pinia], mocks: { $router: { back: vi.fn() } } } });
    await flushPromises();
    wrapper.vm.racePackages = [{ shopItemId: 's1', name: 'Races of The Game', raceIds: ['p-elf'] }];
    await flushPromises();
    return { wrapper, load, update, racesStore };
}

const CLASH_RACES = [
    { ID: 'e', RaceName: 'Elf', RealmID: 'r1' },
    { ID: 'p-elf', RaceName: 'Elf', IsTemplate: true },
];

describe('ManageRaces race notices', () => {
    it('shows a clash notice for owners', async () => {
        const { wrapper, load } = await setup({ races: CLASH_RACES });
        const notice = wrapper.find('.race-clash-notice');
        expect(notice.exists()).toBe(true);
        expect(notice.text()).toContain('Races with the same name');
        expect(notice.text()).toContain('Elf: your race and Races of The Game');
        expect(load).not.toHaveBeenCalled();
    });

    it('hides the clash notice from players', async () => {
        const { wrapper } = await setup({ editor: false, races: CLASH_RACES });
        expect(wrapper.find('.race-clash-notice').exists()).toBe(false);
    });

    it('Move them to Human updates each character', async () => {
        const { wrapper, update, load } = await setup({
            races: [
                { ID: 'men', RaceName: 'Men', RealmID: 'r1', IsDisabled: true, ReplacedBy: { RaceID: 'h', RaceName: 'Human', PackageID: 's1', PackageName: 'Races of The Game' } },
                { ID: 'h', RaceName: 'Human', IsTemplate: true },
            ],
            characters: { a: { ID: 'a', RealmID: 'r1', Races: ['Men', 'Elf'] }, b: { ID: 'b', RealmID: 'r1', Races: ['Dwarf'] } },
        });
        expect(load).toHaveBeenCalled();
        const notice = wrapper.find('.replaced-race-notice');
        expect(notice.text()).toContain('Characters still using Men');
        expect(notice.text()).toContain("Races of The Game's Human replaced your Men race. 1 character still lists Men.");
        await wrapper.find('.replaced-race-notice .btn-move').trigger('click');
        await flushPromises();
        expect(update).toHaveBeenCalledTimes(1);
        expect(update).toHaveBeenCalledWith('a', { Races: ['Human', 'Elf'] });
        expect(notifySuccess).toHaveBeenCalledWith('Moved 1 character to Human.');
    });

    it('clears the clash notice once a reload no longer returns the template', async () => {
        const { wrapper, racesStore } = await setup({ races: CLASH_RACES });
        expect(wrapper.find('.race-clash-notice').exists()).toBe(true);
        apiGet.mockResolvedValueOnce({ status: 200, data: [CLASH_RACES[0]] });
        await racesStore.loadRaces(true);
        await flushPromises();
        expect(racesStore.races['p-elf']).toBeDefined();
        expect(wrapper.find('.race-clash-notice').exists()).toBe(false);
    });

    it('ignores races left over from another realm', async () => {
        const { wrapper, racesStore } = await setup({ races: CLASH_RACES });
        racesStore.raceListsByRealm = { r1: ['e'], r2: ['e', 'p-elf'] };
        await flushPromises();
        expect(wrapper.find('.race-clash-notice').exists()).toBe(false);
    });

    it('counts and moves only characters of the active realm', async () => {
        const { wrapper, update } = await setup({
            races: [{ ID: 'men', RaceName: 'Men', RealmID: 'r1', IsDisabled: true, ReplacedBy: { RaceName: 'Human', PackageName: 'Pack' } }],
            characters: {
                a: { ID: 'a', RealmID: 'r1', Races: ['Men'] },
                z: { ID: 'z', RealmID: 'r2', Races: ['Men'] },
            },
        });
        expect(wrapper.find('.replaced-race-notice').text()).toContain('1 character still lists Men.');
        await wrapper.find('.btn-move').trigger('click');
        await flushPromises();
        expect(update).toHaveBeenCalledTimes(1);
        expect(update).toHaveBeenCalledWith('a', { Races: ['Human'] });
    });

    it('reports a failed move', async () => {
        const { wrapper, update } = await setup({
            races: [{ ID: 'men', RaceName: 'Men', RealmID: 'r1', IsDisabled: true, ReplacedBy: { RaceName: 'Human', PackageName: 'Pack' } }],
            characters: { a: { ID: 'a', RealmID: 'r1', Races: ['Men'] } },
        });
        update.mockResolvedValue(null);
        await wrapper.find('.btn-move').trigger('click');
        await flushPromises();
        expect(notifyError).toHaveBeenCalledWith('Some characters could not be moved. Try again.');
    });
});
