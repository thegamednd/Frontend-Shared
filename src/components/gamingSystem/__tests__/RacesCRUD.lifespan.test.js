import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const put = vi.fn(async () => ({ data: {} }));
const post = vi.fn(async () => ({ data: {} }));
vi.mock('@shared/utils/api', () => ({ default: { put: (...a) => put(...a), post: (...a) => post(...a), get: vi.fn(async () => ({ data: {} })) } }));
vi.mock('@ckeditor/ckeditor5-vue', () => ({ Ckeditor: { template: '<div />' } }));

const RACES = [
    { ID: 'h', RaceName: 'Human', RealmID: 'r1', Content: 'x', Tags: [], LifespanPercent: 100 },
    { ID: 'd', RaceName: 'Dwarf', IsTemplate: true, Content: 'x', Tags: [], LifespanPercent: 400 },
    { ID: 'e', RaceName: 'Elf', RealmID: 'r1', Content: 'x', Tags: [], LifespanPercent: 750 },
    { ID: 'g', RaceName: 'Demi-God', RealmID: 'r1', Content: 'x', Tags: [], LifespanPercent: 900, Immortal: true },
    { ID: 't', RaceName: 'Titan', IsTemplate: true, Content: 'x', Tags: [], Immortal: true },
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

async function setup(lifespan = 80) {
    const pinia = createPinia(); setActivePinia(pinia);
    const realmStore = useRealmStore();
    realmStore.activeRealmId = 'r1';
    realmStore.realms = { r1: { RealmID: 'r1', HumanLifespan: lifespan } };
    HTMLDialogElement.prototype.showModal = HTMLDialogElement.prototype.showModal || function () {};
    HTMLDialogElement.prototype.close = HTMLDialogElement.prototype.close || function () {};
    const wrapper = mount(RacesCRUD, {
        props: { realmId: 'r1' },
        global: { plugins: [pinia], stubs: { DeleteRaceWarning: true, EntryListEditor: true, ckeditor: true } },
    });
    await flushPromises();
    await flushPromises();
    return wrapper;
}

async function openRace(wrapper, name) {
    const row = wrapper.findAll('.table-row').find(r => r.text().includes(name));
    await row.trigger('click');
    await flushPromises();
}

describe('RacesCRUD lifespan', () => {
    beforeEach(() => { put.mockClear(); post.mockClear(); });

    it('shows expected years in the list', async () => {
        const w = await setup();
        const elf = w.findAll('.table-row').find(r => r.text().includes('Elf'));
        expect(elf.text()).toContain('about 600 years');
    });

    it('sends LifespanPercent when editing Elf with 300', async () => {
        const w = await setup();
        await openRace(w, 'Elf');
        await w.find('#raceLifespan').setValue('300');
        await w.find('button.btn-primary').trigger('click');
        await flushPromises();
        expect(put).toHaveBeenCalledTimes(1);
        expect(put.mock.calls[0][1].LifespanPercent).toBe(300);
    });

    it('will not save a race whose lifespan was cleared', async () => {
        const w = await setup();
        await openRace(w, 'Elf');
        await w.find('#raceLifespan').setValue('');
        expect(w.text()).toContain('Required. 100 is a human lifespan, about 80 years.');
        expect(w.find('button.btn-primary').attributes('disabled')).toBeDefined();
        await w.find('button.btn-primary').trigger('click');
        await flushPromises();
        expect(put).not.toHaveBeenCalled();
    });

    it('disables the input for Human', async () => {
        const w = await setup();
        await openRace(w, 'Human');
        const input = w.find('#raceLifespan');
        expect(input.attributes('disabled')).toBeDefined();
        expect(w.text()).toContain('Always 100%');
    });

    it('a custom version opens with the template value and sends it', async () => {
        const w = await setup();
        await openRace(w, 'Dwarf');
        expect(w.find('#raceLifespan').element.value).toBe('400');
        await w.find('button.btn-primary').trigger('click');
        await flushPromises();
        expect(post).toHaveBeenCalledTimes(1);
        expect(post.mock.calls[0][1].LifespanPercent).toBe(400);
        expect(post.mock.calls[0][1].Replaces).toBe('d');
    });

    it('override with a typed value sends that value', async () => {
        const w = await setup();
        await openRace(w, 'Dwarf');
        await w.find('#raceLifespan').setValue('250');
        await w.find('button.btn-primary').trigger('click');
        await flushPromises();
        expect(post.mock.calls[0][1].LifespanPercent).toBe(250);
    });

    it('shows the years the stored value gives', async () => {
        const w = await setup(62);
        await openRace(w, 'Dwarf');
        expect(w.text()).toContain('About 248 years');
        expect(w.text()).not.toContain('Leave blank');
    });

    it('typed value drives the preview', async () => {
        const w = await setup(62);
        await openRace(w, 'Dwarf');
        await w.find('#raceLifespan').setValue('200');
        expect(w.text()).toContain('About 124 years');
    });

    it('a new race must be given a lifespan before it can be created', async () => {
        const w = await setup(62);
        await w.find('.add-btn').trigger('click');
        await flushPromises();
        await w.find('#raceName').setValue('Kenku');
        expect(w.text()).toContain('Required. 100 is a human lifespan, about 62 years.');
        expect(w.find('#raceLifespan').attributes('required')).toBeDefined();
        expect(w.find('button.btn-primary').attributes('disabled')).toBeDefined();
        await w.find('#raceLifespan').setValue('90');
        expect(w.text()).toContain('About 56 years');
        expect(w.find('button.btn-primary').attributes('disabled')).toBeUndefined();
        await w.find('button.btn-primary').trigger('click');
        await flushPromises();
        expect(post.mock.calls[0][1]).toMatchObject({ RaceName: 'Kenku', LifespanPercent: 90 });
    });

    it('a new immortal race needs no lifespan, and Human never does', async () => {
        const w = await setup();
        await w.find('.add-btn').trigger('click');
        await flushPromises();
        await w.find('#raceName').setValue('Titan');
        await w.find('#raceImmortal').setValue(true);
        expect(w.find('button.btn-primary').attributes('disabled')).toBeUndefined();
        await w.find('#raceImmortal').setValue(false);
        await w.find('#raceName').setValue('Human');
        expect(w.find('button.btn-primary').attributes('disabled')).toBeUndefined();
    });
});

describe('RacesCRUD immortal', () => {
    beforeEach(() => { put.mockClear(); post.mockClear(); });
    const save = async (w) => {
        await w.find('button.btn-primary').trigger('click');
        await flushPromises();
    };

    it('lists an immortal race as Immortal instead of by years', async () => {
        const w = await setup();
        const row = w.findAll('.table-row').find(r => r.text().includes('Demi-God'));
        expect(row.text()).toContain('Immortal');
        expect(row.text()).not.toContain('Lives about');
    });

    it('ticking it switches the lifespan off, and saving leaves the stored lifespan alone', async () => {
        const w = await setup();
        await openRace(w, 'Elf');
        expect(w.find('#raceImmortal').element.checked).toBe(false);
        await w.find('#raceLifespan').setValue('3');
        await w.find('#raceImmortal').setValue(true);
        expect(w.find('#raceLifespan').attributes('disabled')).toBeDefined();
        expect(w.text()).not.toContain('Enter a whole number from 10 to 10000.');
        await save(w);
        expect(put.mock.calls[0][1].Immortal).toBe(true);
        expect('LifespanPercent' in put.mock.calls[0][1]).toBe(false);
    });

    it('unticking it sends false, so the old lifespan counts again', async () => {
        const w = await setup();
        await openRace(w, 'Demi-God');
        expect(w.find('#raceImmortal').element.checked).toBe(true);
        await w.find('#raceImmortal').setValue(false);
        await save(w);
        expect(put.mock.calls[0][1]).toMatchObject({ Immortal: false, LifespanPercent: 900 });
    });

    it('a custom version of an immortal template can be made mortal', async () => {
        const w = await setup();
        await openRace(w, 'Titan');
        expect(w.find('#raceImmortal').element.checked).toBe(true);
        await w.find('#raceImmortal').setValue(false);
        await w.find('#raceLifespan').setValue('500');
        await save(w);
        expect(post.mock.calls[0][1]).toMatchObject({ Replaces: 't', Immortal: false, LifespanPercent: 500 });
    });

    it('Human cannot be immortal', async () => {
        const w = await setup();
        await openRace(w, 'Human');
        expect(w.find('#raceImmortal').attributes('disabled')).toBeDefined();
        await save(w);
        expect(put.mock.calls[0][1].Immortal).toBe(false);
    });

    it('a new race starts mortal, even after an immortal one was open', async () => {
        const w = await setup();
        await openRace(w, 'Demi-God');
        await w.find('.close-btn').trigger('click');
        await flushPromises();
        await w.find('.add-btn').trigger('click');
        await flushPromises();
        expect(w.find('#raceImmortal').element.checked).toBe(false);
    });
});
