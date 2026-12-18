import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

vi.mock('@shared/utils/api', () => ({ default: { put: vi.fn(), post: vi.fn(), get: vi.fn(async () => ({ data: {} })) } }));
vi.mock('@ckeditor/ckeditor5-vue', () => ({ Ckeditor: { template: '<div />' } }));

let RACES = [];
vi.mock('@shared/stores/races', () => ({
    useRacesStore: () => ({
        loadRaces: async () => undefined,
        getRaceById: (id) => RACES.find(r => r.ID === id),
        getRace: async (id) => RACES.find(r => r.ID === id),
        get getRacesForCurrentRealm() { return RACES; }, loaded: true,
        invalidate: () => undefined, fetchRaces: async () => RACES,
    }),
}));

import RacesCRUD from '../RacesCRUD.vue';
import { useRealmStore } from '@shared/stores/realm';

const PACK = 'pack';
const REPLACED_BY = { RaceID: 'p-human', RaceName: 'Human', PackageID: PACK, PackageName: 'Races of The Game' };
// An RF-shaped system: the pack lists its races by ID; the free Human is in no product.
const RF_PRODUCTS = [
    { ID: PACK, Name: 'Races of The Game', Price: 3.99, Items: [{ Type: 'Races', IDs: ['p-human', 'p-elf'] }] },
];
const free = (extra = {}) => ({ ID: 'free-human', RaceName: 'Human', IsTemplate: true, Content: 'x', Tags: [], LifespanPercent: 100, ...extra });
const PACK_RACES = [
    { ID: 'p-human', RaceName: 'Human', IsTemplate: true, Content: 'x', Tags: [], LifespanPercent: 100 },
    { ID: 'p-elf', RaceName: 'Elf', IsTemplate: true, Content: 'x', Tags: [], LifespanPercent: 900 },
];

async function setup(races, props, { showDisabled = false } = {}) {
    RACES = races;
    const pinia = createPinia(); setActivePinia(pinia);
    const realmStore = useRealmStore();
    realmStore.activeRealmId = 'r1';
    realmStore.realms = { r1: { RealmID: 'r1', HumanLifespan: 80 } };
    const wrapper = mount(RacesCRUD, {
        props: { realmId: 'r1', ...props },
        global: { plugins: [pinia], stubs: { DeleteRaceWarning: true, EntryListEditor: true, ckeditor: true } },
    });
    await flushPromises(); await flushPromises();
    if (showDisabled) await wrapper.find('.toggle-disabled-btn').trigger('click');
    return wrapper;
}

const rowNames = (w) => w.findAll('.table-row .col-name').map(c => c.text());
const NOTE = "Replaced by Races of The Game's Human. It comes back if you switch that pack off.";

describe('RacesCRUD with package-card allowedRaceIds', () => {
    it('pack on: the replaced free Human shows its note under Show disabled, without Restore', async () => {
        const w = await setup(
            [free({ IsDisabled: true, ReplacedBy: REPLACED_BY }), ...PACK_RACES],
            { allowedRaceIds: ['p-human', 'p-elf'], systemProducts: RF_PRODUCTS },
            { showDisabled: true },
        );
        const rows = w.findAll('.table-row').filter(r => r.text().includes(NOTE));
        expect(rows).toHaveLength(1);
        await rows[0].trigger('click');
        await flushPromises();
        expect(w.find('.replaced-note--form').text()).toContain(NOTE);
        expect(w.text()).not.toContain('Restore');
    });

    it('pack off (allowedRaceIds []): the free Human shows, enabled', async () => {
        const w = await setup([free()], { allowedRaceIds: [], systemProducts: RF_PRODUCTS });
        expect(rowNames(w)).toEqual(['Human']);
        expect(w.find('.table-row').classes()).not.toContain('disabled-race');
    });

    it('The Game-shaped products: the package filter is unchanged', async () => {
        const products = [
            { ID: 'ess', GrantToNewAccounts: true, IsSystemProduct: true, Items: [{ Type: 'Races', IDs: ['g-human'] }] },
            { ID: 'complete', Price: 20, Items: [{ Type: 'Races', IDs: [] }] },
        ];
        const races = [
            { ID: 'g-human', RaceName: 'Human', IsTemplate: true, Content: 'x', Tags: [], LifespanPercent: 100 },
            { ID: 'g-elf', RaceName: 'Elf', IsTemplate: true, Content: 'x', Tags: [], LifespanPercent: 900 },
        ];
        const w = await setup(races, { allowedRaceIds: ['g-human'], systemProducts: products });
        expect(rowNames(w)).toEqual(['Human']);
    });
});
