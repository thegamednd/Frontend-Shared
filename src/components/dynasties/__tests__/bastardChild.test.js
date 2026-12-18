// shared/src/components/dynasties/__tests__/bastardChild.test.js
// Recording a child born outside marriage, and the parents who go with one.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

vi.mock('@shared/utils/api', () => ({
    default: { get: vi.fn(async () => ({ data: { data: {} } })), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
vi.mock('@shared/stores/realm', () => ({
    useRealmStore: () => ({ activeRealm: { DateSuffix: { Abbr: 'SF' } } }),
}));
vi.mock('@shared/stores/user', () => ({ useUserStore: () => ({ isDM: true, isAdmin: false }) }));
vi.mock('@shared/stores/character', () => ({
    useCharacterStore: () => ({ fetchCharacters: vi.fn(), characters: {} }),
}));

import PersonEditDialog from '../PersonEditDialog.vue';
import { useDynastiesStore } from '@shared/stores/dynasties';

beforeEach(() => {
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    HTMLDialogElement.prototype.showModal = vi.fn(function showModal() { this.open = true; });
    HTMLDialogElement.prototype.close = vi.fn(function close() { this.open = false; });
});

const oswin = { id: 'osw', name: 'Oswin', gender: 'male', houseId: 'h1' };
const hild = { id: 'hil', name: 'Hild', houseId: 'h1' };

function mountDialog() {
    const store = useDynastiesStore();
    store.houses = [{ id: 'h1', name: 'Vane', livingCount: 1 }];
    store.status = { limits: { hardCap: 12, maxGenerations: 3, family: 'free' } };
    let n = 0;
    store.savePerson = vi.fn(async (p) => ({ id: `new${++n}`, ...p }));
    store.fetchHouses = vi.fn();
    const w = mount(PersonEditDialog, { attachTo: document.body });
    return { w, store };
}

// Each dialog holds the form for a new parent inside it, so look only at what belongs to this one.
const own = (dialog, selector) => dialog.findAll(selector).filter((e) => e.element.closest('dialog') === dialog.element);
const outer = (w) => w.find('dialog.person-dialog');
const nested = (w) => outer(w).find('dialog.person-dialog');
const button = (scope, text) => scope.findAll('button').find((b) => b.text() === text);
const check = (dialog, text) => own(dialog, 'label.check').find((l) => l.text().includes(text))?.find('input');
const birth = (dialog) => own(dialog, 'select[id$="-birth"]')[0];
const slots = (dialog) => own(dialog, '.source-field');

async function fillIn(dialog, name, born) {
    await own(dialog, 'input[data-field="name"]')[0].setValue(name);
    await own(dialog, 'input[data-field="born"]')[0].setValue(born);
}
async function submit(dialog) {
    await own(dialog, 'form')[0].trigger('submit');
    await flushPromises();
}

async function addChild({ bastard = false, married = true } = {}) {
    const page = mountDialog();
    page.w.vm.open({
        defaults: { houseId: 'h1', fatherId: 'osw', ...(bastard ? { legitimate: false } : {}) },
        context: {
            anchor: oswin,
            role: 'child',
            bastard,
            partners: married ? [hild] : [],
            marriages: married ? [{ spouseId: 'hil', from: 200 }] : [],
        },
        source: 'new',
    });
    await flushPromises();
    return page;
}

async function addMother(w) {
    await button(slots(outer(w))[1], 'New person').trigger('click');
    await flushPromises();
    return nested(w);
}

describe('Birth', () => {
    it('offers the three choices, the marriage first', async () => {
        const { w } = await addChild();
        expect(birth(outer(w)).findAll('option').map((o) => o.text())).toEqual([
            'Work it out from the marriage',
            'Born in wedlock',
            'Bastard',
        ]);
        expect(birth(outer(w)).element.value).toBe('auto');
    });

    it.each([['auto', undefined], ['yes', true], ['no', false]])('%s saves legitimate as %s', async (value, legitimate) => {
        const { w, store } = await addChild();
        await fillIn(outer(w), 'Bran', '212');
        await birth(outer(w)).setValue(value);
        await submit(outer(w));
        expect(store.savePerson.mock.calls[0][0].legitimate).toBe(legitimate);
    });

    it('can be set on someone already in the tree', async () => {
        const { w, store } = mountDialog();
        w.vm.open({
            person: { id: 'cat', name: 'Catrin', houseId: 'h1', gender: 'female', born: 212, fatherId: 'osw', titles: [] },
            context: { anchor: null, role: null, partners: [] },
        });
        await flushPromises();
        await birth(outer(w)).setValue('no');
        await submit(outer(w));
        expect(store.savePerson.mock.calls[0][0]).toMatchObject({ id: 'cat', fatherId: 'osw', legitimate: false });
    });

    it('says to choose Bastard when the other parent is blank', async () => {
        const { w } = await addChild();
        const hint = outer(w).find(`#${birth(outer(w)).attributes('aria-describedby')}`);
        expect(hint.text()).toContain('legitimacy unknown');
        expect(hint.text()).toContain('choose Bastard');
    });

    it('offers the spouse again once Birth leaves Bastard', async () => {
        const { w } = await addChild();
        expect(button(slots(outer(w))[1], 'Hild')).toBeTruthy();
        await birth(outer(w)).setValue('no');
        expect(button(slots(outer(w))[1], 'Hild')).toBeUndefined();
        await birth(outer(w)).setValue('auto');
        expect(button(slots(outer(w))[1], 'Hild')).toBeTruthy();
    });
});

describe('Adding a bastard child', () => {
    it.each([true, false])('starts on Bastard and is not a secret, married: %s', async (married) => {
        const { w, store } = await addChild({ bastard: true, married });
        expect(outer(w).find('h3').text()).toBe('Add a bastard child');
        expect(birth(outer(w)).element.value).toBe('no');
        expect(button(slots(outer(w))[1], 'Hild')).toBeUndefined();
        expect(check(outer(w), "The family doesn't know").element.checked).toBe(false);
        await fillIn(outer(w), 'Catrin', '212');
        await submit(outer(w));
        const payload = store.savePerson.mock.calls[0][0];
        expect(payload).toMatchObject({ fatherId: 'osw', motherId: null, legitimate: false });
        expect(payload.hidden).toBeUndefined();
    });

    it('still saves a secret child as hidden', async () => {
        const { w, store } = await addChild();
        await fillIn(outer(w), 'Catrin', '212');
        await check(outer(w), "The family doesn't know").setValue(true);
        expect(birth(outer(w)).element.value).toBe('no');
        expect(birth(outer(w)).element.disabled).toBe(true);
        await submit(outer(w));
        expect(store.savePerson.mock.calls[0][0]).toMatchObject({ hidden: true, legitimate: false });
    });

    it('stays on Bastard for Save and add another', async () => {
        const { w } = await addChild({ bastard: true });
        await fillIn(outer(w), 'Catrin', '212');
        await button(outer(w), 'Save and add another').trigger('click');
        await flushPromises();
        expect(own(outer(w), 'input[data-field="name"]')[0].element.value).toBe('');
        expect(birth(outer(w)).element.value).toBe('no');
    });
});

describe('A new parent added from the child form', () => {
    it('starts on Will not marry for a bastard, says why, and can be unticked', async () => {
        const { w, store } = await addChild({ bastard: true });
        const mother = await addMother(w);
        expect(mother.find('h3').text()).toBe('Add a mother');
        expect(check(mother, 'Will not marry').element.checked).toBe(true);
        expect(mother.text()).toContain('Untick it');
        expect(check(mother, "The family doesn't know")).toBeUndefined();
        await fillIn(mother, 'Bella', '190');
        await submit(mother);
        expect(store.savePerson.mock.calls[0][0]).toMatchObject({
            name: 'Bella', gender: 'female', houseId: 'h1', willNotMarry: true,
        });
        expect(slots(outer(w))[1].find('.chosen-name').text()).toBe('Bella');
    });

    it('starts on Will not marry when only the marriages make the child a bastard', async () => {
        const { w } = await addChild();
        expect(check(await addMother(w), 'Will not marry').element.checked).toBe(true);
    });

    it('leaves it unticked for a child born in wedlock', async () => {
        const { w } = await addChild();
        await birth(outer(w)).setValue('yes');
        expect(check(await addMother(w), 'Will not marry').element.checked).toBe(false);
    });

    it('leaves it unticked for an adoptive parent', async () => {
        const { w } = await addChild();
        await check(outer(w), 'Adopted').setValue(true);
        expect(check(await addMother(w), 'Will not marry').element.checked).toBe(false);
    });
});

describe('Adding a father or mother', () => {
    it('can pick someone already in a tree, never the child', async () => {
        const { w, store } = mountDialog();
        store.search = vi.fn(async () => [
            { id: 'cat', name: 'Bellatrix', houseName: 'Vane' },
            { id: 'bel', name: 'Bella', houseName: 'Vane', born: 190 },
        ]);
        w.vm.open({
            defaults: { houseId: 'h1', gender: 'female' },
            context: { role: 'mother', partners: [], excludeIds: ['cat'] },
            source: 'choose',
        });
        await flushPromises();
        await button(outer(w), 'Already in a tree').trigger('click');
        await outer(w).find('.person-picker input').setValue('bell');
        await new Promise((r) => setTimeout(r, 300));
        await flushPromises();
        const hits = outer(w).findAll('.hits button');
        expect(hits.map((h) => h.find('.hit-name').text())).toEqual(['Bella']);
        await hits[0].trigger('click');
        expect(w.emitted('picked')[0][0].id).toBe('bel');
        expect(store.savePerson).not.toHaveBeenCalled();
        expect(outer(w).element.open).toBe(false);
    });

    it('is not offered when adding a child', async () => {
        const { w } = mountDialog();
        w.vm.open({ context: { role: 'child', anchor: oswin, partners: [] }, source: 'choose' });
        await flushPromises();
        expect(button(outer(w), 'New person')).toBeTruthy();
        expect(button(outer(w), 'Already in a tree')).toBeUndefined();
    });
});
