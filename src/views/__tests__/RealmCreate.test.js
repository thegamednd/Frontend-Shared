import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

vi.mock('@shared/utils/api', () => ({ default: { get: vi.fn(async () => ({ data: {} })), post: vi.fn() } }));
const push = vi.fn();
vi.mock('vue-router', () => ({
    useRouter: () => ({ push, resolve: ({ path, query }) => ({ href: `${path}?${new URLSearchParams(query)}` }) }),
}));

import RealmCreate from '../RealmCreate.vue';
import { useRealmStore } from '@shared/stores/realm';
import { useAccountStore } from '@shared/stores/account';
import { useUserStore } from '@shared/stores/user';

const ME = 'acct-me';
const SYSTEM = 'gs-1';

function realm(id, overrides = {}) {
    return { RealmID: id, Name: `Realm ${id}`, AccountID: ME, SubscriptionPlan: 'free', GamingSystem: { classes: SYSTEM }, Players: {}, ...overrides };
}

async function setup(realms) {
    const pinia = createPinia();
    setActivePinia(pinia);
    useAccountStore().account = { AccountID: ME, Realms: 2 };
    useUserStore().loaded = true;
    useRealmStore().realms = Object.fromEntries(realms.map(r => [r.RealmID, r]));
    const wrapper = mount(RealmCreate, { global: { plugins: [pinia], stubs: { Ckeditor: true } } });
    await flushPromises();
    return wrapper;
}

const realmLinks = (wrapper) => wrapper.findAll('.limit-realm-link');

describe('RealmCreate at the free realm limit', () => {
    let confirm;
    beforeEach(() => {
        vi.stubEnv('VITE_GAMING_SYSTEM_ID', SYSTEM);
        push.mockClear();
        confirm = vi.fn(() => false);
        vi.stubGlobal('confirm', confirm);
    });
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it('returns to the account without asking for confirmation', async () => {
        const wrapper = await setup([realm('a'), realm('b')]);
        await wrapper.findAll('button').find(b => b.text().includes('Return to Account')).trigger('click');
        await wrapper.find('.btn-cancel').trigger('click');
        expect(confirm).not.toHaveBeenCalled();
        expect(push.mock.calls).toEqual([['/account'], ['/account']]);
    });

    it('still asks for confirmation while the form is showing', async () => {
        const wrapper = await setup([realm('a')]);
        expect(realmLinks(wrapper)).toHaveLength(0);
        await wrapper.find('.btn-cancel').trigger('click');
        expect(confirm).toHaveBeenCalledOnce();
        expect(push).not.toHaveBeenCalled();
    });

    it('links to each realm the user owns in this system, by name', async () => {
        const wrapper = await setup([
            realm('b', { Name: 'Zanth' }),
            realm('a', { Name: 'Aldermoor' }),
            realm('paid', { Name: 'Morwen', SubscriptionPlan: 'standard' }),
            realm('joined', { AccountID: 'acct-other' }),
            realm('elsewhere', { GamingSystem: { classes: 'gs-2' } }),
        ]);
        expect(realmLinks(wrapper).map(l => l.find('.limit-realm-name').text())).toEqual(['Aldermoor', 'Morwen', 'Zanth']);
        expect(realmLinks(wrapper).map(l => l.attributes('href'))).toEqual(['/?realm=a', '/?realm=paid', '/?realm=b']);
    });
});
