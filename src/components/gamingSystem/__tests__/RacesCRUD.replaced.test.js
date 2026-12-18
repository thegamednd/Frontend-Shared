import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const put = vi.fn(async () => ({ data: {} }));
const post = vi.fn(async () => ({ data: {} }));
vi.mock('@shared/utils/api', () => ({ default: { put: (...a) => put(...a), post: (...a) => post(...a), get: vi.fn(async () => ({ data: {} })) } }));
vi.mock('@ckeditor/ckeditor5-vue', () => ({ Ckeditor: { template: '<div />' } }));

const RACES = [
    { ID: 'h', RaceName: 'Human', IsTemplate: true, IsDisabled: true, Content: 'x', Tags: [], LifespanPercent: 100,
      ReplacedBy: { RaceID: 'p-h', RaceName: 'Human', PackageID: 's1', PackageName: 'Races of The Game' } },
    { ID: 'men', RaceName: 'Men', RealmID: 'r1', IsDisabled: true, Content: 'x', Tags: [], LifespanPercent: 100,
      ReplacedBy: { RaceID: 'h', RaceName: 'Human', PackageID: 's1', PackageName: 'Races of The Game' } },
    { ID: 'd', RaceName: 'Dwarf', RealmID: 'r1', IsDisabled: true, Content: 'x', Tags: [], LifespanPercent: 400 },
];
vi.mock('@shared/stores/races', () => ({
    useRacesStore: () => ({
        loadRaces: async () => undefined,
        getRaceById: (id) => RACES.find(r => r.ID === id),
        getRace: async (id) => RACES.find(r => r.ID === id),
        getRacesForCurrentRealm: RACES, loaded: true,
        invalidate: () => undefined, fetchRaces: async () => RACES,
    }),
}));

import RacesCRUD from '../RacesCRUD.vue';
import { useRealmStore } from '@shared/stores/realm';

async function setup() {
    const pinia = createPinia(); setActivePinia(pinia);
    const realmStore = useRealmStore();
    realmStore.activeRealmId = 'r1';
    realmStore.realms = { r1: { RealmID: 'r1', HumanLifespan: 80 } };
    HTMLDialogElement.prototype.showModal = HTMLDialogElement.prototype.showModal || function () {};
    HTMLDialogElement.prototype.close = HTMLDialogElement.prototype.close || function () {};
    const wrapper = mount(RacesCRUD, {
        props: { realmId: 'r1' },
        global: { plugins: [pinia], stubs: { DeleteRaceWarning: true, EntryListEditor: true, ckeditor: true } },
    });
    await flushPromises(); await flushPromises();
    await wrapper.find('.toggle-disabled-btn').trigger('click');
    return wrapper;
}

const NOTE = "Replaced by Races of The Game's Human. It comes back if you switch that pack off.";

describe('RacesCRUD replaced races', () => {
    it('shows no Restore for a replaced race, and shows the note', async () => {
        const w = await setup();
        const row = w.findAll('.table-row').find(r => r.text().includes('Men'));
        expect(row.text()).toContain(NOTE);
        await row.trigger('click');
        await flushPromises();
        expect(w.find('.replaced-note').text()).toContain(NOTE);
        expect(w.text()).not.toContain('Restore');
    });

    it('still offers Restore for an ordinary disabled race', async () => {
        const w = await setup();
        await w.findAll('.table-row').find(r => r.text().includes('Dwarf')).trigger('click');
        await flushPromises();
        expect(w.text()).toContain('Restore');
    });

    it('saving a replaced race sends no IsDisabled and no ReplacedBy', async () => {
        const w = await setup();
        await w.findAll('.table-row').find(r => r.text().includes('Human')).trigger('click');
        await flushPromises();
        await w.find('button.btn-primary').trigger('click');
        await flushPromises();
        const body = (post.mock.calls[0] || put.mock.calls[0])[1];
        expect(post).toHaveBeenCalledTimes(1);
        expect(body.Replaces).toBe('h');
        expect('IsDisabled' in body).toBe(false);
        expect('ReplacedBy' in body).toBe(false);
    });
});
