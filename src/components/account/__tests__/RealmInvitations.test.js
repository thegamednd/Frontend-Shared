import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const get = vi.fn(async (url) => (url === '/invitations/user' ? { data: { invitations: [] } } : { data: {} }));
vi.mock('@shared/utils/api', () => ({ default: { get: (...a) => get(...a) } }));
const push = vi.fn();
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));

import RealmInvitations from '../RealmInvitations.vue';
import { useRealmStore } from '@shared/stores/realm';
import { useAccountStore } from '@shared/stores/account';

const ME = 'acct-me';

function realm(id, overrides = {}) {
    return { RealmID: id, AccountID: ME, SubscriptionPlan: 'free', GamingSystem: { classes: 'gs-1' }, Players: {}, ...overrides };
}

async function setup(realms, { freeRealms = 2 } = {}) {
    const pinia = createPinia();
    setActivePinia(pinia);
    useAccountStore().account = { AccountID: ME, Realms: freeRealms };
    useRealmStore().realms = Object.fromEntries(realms.map(r => [r.RealmID, r]));
    const wrapper = mount(RealmInvitations, { global: { plugins: [pinia] } });
    await flushPromises();
    return wrapper;
}

describe('RealmInvitations free realm limit', () => {
    beforeEach(() => { get.mockClear(); push.mockClear(); });

    it('does not limit a user who only belongs to other people\'s realms', async () => {
        const wrapper = await setup([
            realm('a', { AccountID: 'acct-a' }),
            realm('b', { AccountID: 'acct-b' }),
            realm('c', { AccountID: 'acct-c' }),
        ]);
        expect(wrapper.text()).not.toContain('Realm Limit Reached');
        expect(wrapper.text()).toContain('Create Your First Realm');
    });

    it('limits a user who owns as many free realms as the limit', async () => {
        const wrapper = await setup([realm('a'), realm('b')]);
        expect(wrapper.text()).toContain('Realm Limit Reached');
    });

    it('does not count paid realms the user owns', async () => {
        const wrapper = await setup([
            realm('a', { SubscriptionPlan: 'standard' }),
            realm('b', { SubscriptionPlan: 'standard' }),
            realm('c'),
        ]);
        expect(wrapper.text()).not.toContain('Realm Limit Reached');
    });

    it('lets the create button through for a member of many realms', async () => {
        const wrapper = await setup([realm('a', { AccountID: 'acct-a' }), realm('b', { AccountID: 'acct-b' })]);
        const createButton = wrapper.findAll('button').find(b => b.text().includes('Create Your First Realm'));
        await createButton.trigger('click');
        expect(push).toHaveBeenCalledWith('/realm/create');
    });
});
