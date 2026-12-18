// The age adjustment and the name order: what the person and house forms send, and what the panel shows.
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
    useCharacterStore: () => ({ fetchCharacters: vi.fn(), characters: {} }),
}));

import PersonEditDialog from '../PersonEditDialog.vue';
import HouseEditDialog from '../HouseEditDialog.vue';
import PersonPanel from '../PersonPanel.vue';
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
const edda = { id: 'p1', name: 'Edda', houseId: 'h1', gender: 'female', born: 212 };

describe('PersonEditDialog: age adjustment', () => {
    it('sends whole years either way, and null for blank or 0', async () => {
        const { w, save, sent } = await personForm({ person: edda });
        const field = w.find('input[data-field="ageAdjust"]');
        expect(field.element.value).toBe('');
        await save();
        expect(sent().ageAdjust).toBeNull();
        for (const [typed, want] of [['30', 30], ['-40', -40], ['0', null]]) {
            w.vm.open({ person: edda });
            await flushPromises();
            await field.setValue(typed);
            await save();
            expect(sent().ageAdjust).toBe(want);
        }
    });

    it('starts from the saved value', async () => {
        const { w } = await personForm({ person: { ...edda, ageAdjust: -12 } });
        expect(w.find('input[data-field="ageAdjust"]').element.value).toBe('-12');
    });

    it('refuses a fraction or a number out of range before saving', async () => {
        const { w, save, store } = await personForm({ person: edda });
        const field = w.find('input[data-field="ageAdjust"]');
        await field.setValue('1.5');
        expect(w.text()).toContain('Enter a whole number of years.');
        await save();
        await field.setValue('10001');
        expect(w.text()).toContain('-10000 to 10000');
        await save();
        expect(store.savePerson).not.toHaveBeenCalled();
        expect(w.find('.save-error').text()).toContain('lifespan');
    });
});

describe('PersonEditDialog: lifespan percentage', () => {
    it('sends the number, or null for blank and 100', async () => {
        const { w, save, sent } = await personForm({ person: edda });
        const field = w.find('input[data-field="lifespanPct"]');
        expect(field.element.value).toBe('');
        for (const [typed, want] of [['', null], ['200', 200], ['62.5', 62.5], ['100', null]]) {
            w.vm.open({ person: edda });
            await flushPromises();
            await field.setValue(typed);
            await save();
            expect(sent().lifespanPct).toBe(want);
        }
    });

    it('starts from the saved value and refuses 0', async () => {
        const { w, save, store } = await personForm({ person: { ...edda, lifespanPct: 150 } });
        const field = w.find('input[data-field="lifespanPct"]');
        expect(field.element.value).toBe('150');
        await field.setValue('0');
        expect(w.text()).toContain('Enter a number above 0, up to 1000.');
        await save();
        expect(store.savePerson).not.toHaveBeenCalled();
        expect(w.find('.save-error').text()).toContain('lifespan');
    });

    it('sits with the age adjustment in one Lifespan group', async () => {
        const { w } = await personForm({ person: edda });
        const group = w.findAll('fieldset').find((f) => f.find('legend').text() === 'Lifespan');
        expect(group.find('[data-field="lifespanPct"]').exists()).toBe(true);
        expect(group.find('[data-field="ageAdjust"]').exists()).toBe(true);
    });
});

describe('PersonEditDialog: name order', () => {
    it('starts on Inherit and sends the choice', async () => {
        const { w, save, sent } = await personForm({ person: edda });
        const select = w.find('select[data-field="nameOrder"]');
        expect(select.element.value).toBe('inherit');
        await save();
        expect(sent().nameOrder).toBe('inherit');
        w.vm.open({ person: edda });
        await flushPromises();
        await select.setValue('familyFirst');
        await save();
        expect(sent().nameOrder).toBe('familyFirst');
    });

    it('shows the saved order', async () => {
        const { w } = await personForm({ person: { ...edda, nameOrder: 'familyLast' } });
        expect(w.find('select[data-field="nameOrder"]').element.value).toBe('familyLast');
    });
});

describe('HouseEditDialog: family name first', () => {
    async function houseForm(house) {
        const store = useDynastiesStore();
        store.saveHouse = vi.fn(async (h) => ({ id: 'h1', ...h }));
        store.savePerson = vi.fn(async (p) => ({ id: 'p1', ...p }));
        const w = mount(HouseEditDialog, { global: { stubs } });
        w.vm.open(house);
        await flushPromises();
        return { w, store };
    }

    it('a new house sends it, also when the founder is set', async () => {
        const { w, store } = await houseForm();
        expect(w.find('#hf-family-first').element.checked).toBe(false);
        await w.find('#hf-name').setValue('Mori');
        await w.find('#hf-family-first').setValue(true);
        await w.find('input[value="new"]').setValue(true);
        await w.find('#hf-founder').setValue('Mori Haruhisa');
        await w.find('#hf-founder-born').setValue('200');
        await w.find('form').trigger('submit');
        await flushPromises();
        expect(store.saveHouse.mock.calls.map((c) => c[0].familyNameFirst)).toEqual([true, true]);
    });

    it('an edit starts from the saved setting and can clear it', async () => {
        const { w, store } = await houseForm({ id: 'h1', name: 'Mori', familyNameFirst: true });
        expect(w.find('#hf-family-first').element.checked).toBe(true);
        await w.find('#hf-family-first').setValue(false);
        await w.find('form').trigger('submit');
        await flushPromises();
        expect(store.saveHouse.mock.calls[0][0]).toMatchObject({ id: 'h1', familyNameFirst: false });
    });
});

describe('PersonPanel: lifespan percentage', () => {
    const text = (lifespanPct, props = { editable: true }) =>
        mount(PersonPanel, { props: { person: { ...edda, lifespanPct }, ...props }, global: { stubs } }).text();
    it('shows editors the percentage', () => {
        expect(text(200)).toContain("200% of their race's lifespan");
        expect(text(62.5, { dmView: true })).toContain("62.5% of their race's lifespan");
    });
    it('says nothing without one, or to anyone else', () => {
        expect(text(undefined)).not.toContain("race's lifespan");
        expect(text(200, {})).not.toContain("race's lifespan");
    });
});

describe('PersonPanel: age adjustment', () => {
    const text = (ageAdjust, props = { editable: true }) =>
        mount(PersonPanel, { props: { person: { ...edda, ageAdjust }, ...props }, global: { stubs } }).text();

    it('tells editors how the age was moved', () => {
        expect(text(30)).toContain('Aged 30 years early');
        expect(text(-40)).toContain('Life extended by 40 years');
        expect(text(1)).toContain('Aged 1 year early');
        expect(text(-40, { dmView: true })).toContain('Life extended by 40 years');
    });

    it('says nothing without one, or to anyone else', () => {
        expect(text(undefined)).not.toContain('Age adjustment');
        expect(text(30, {})).not.toContain('Age adjustment');
    });
});
