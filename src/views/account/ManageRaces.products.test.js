import { describe, it, expect, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const PACK = { ID: 'pack', Name: 'Races of The Game', Price: 3.99, Items: [{ Type: 'Races', IDs: ['p-human', 'p-elf'] }] };
const OTHER = { ID: 'other', Name: 'Another pack', Price: 2.99, Items: [{ Type: 'Races', IDs: ['p-orc'] }] };

vi.mock('@shared/utils/api', () => ({ default: { get: vi.fn(async () => ({ data: {} })), put: vi.fn() } }));
vi.mock('axios', () => {
    const client = {
        get: vi.fn(async (url) => ({ data: String(url).endsWith('/pack') ? PACK : {} })),
        put: vi.fn(async () => ({ data: null })),
        interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
    };
    client.create = () => client;
    return { default: client };
});
vi.mock('@shared/composables/useNotifications', () => ({ useNotifications: () => ({ notifySuccess: vi.fn(), notifyError: vi.fn() }) }));
vi.mock('@shared/components/gamingSystem/RacesCRUD.vue', () => ({
    default: { name: 'RacesCRUD', props: ['gamingSystemId', 'realmId', 'allowedRaceIds', 'systemProducts'], template: '<div />' },
}));

import ManageRaces from './ManageRaces.vue';
import { useRealmStore } from '@shared/stores/realm';
import { useAccountStore } from '@shared/stores/account';
import { useUserStore } from '@shared/stores/user';
import { useGamingSystemsStore } from '@shared/stores/gamingSystems';
import { useShopStore } from '@shared/stores/shop';
import { useRacesStore } from '@shared/stores/races';

describe('ManageRaces passes the system products to RacesCRUD', () => {
    it('gives RacesCRUD every product of the system, not only the owned packages', async () => {
        const pinia = createPinia(); setActivePinia(pinia);
        const realmStore = useRealmStore();
        realmStore.activeRealmId = 'r1';
        realmStore.realms = { r1: { RealmID: 'r1', HumanLifespan: 80, GamingSystem: { races: 'rf' } } };
        Object.defineProperty(realmStore, 'isOwner', { get: () => true, configurable: true });
        Object.defineProperty(realmStore, 'isRealmDM', { get: () => false, configurable: true });
        const systems = useGamingSystemsStore();
        systems.systems = { rf: { ID: 'rf', Name: 'RealmForge' } };
        systems.loaded = true;
        useAccountStore().account = { AccountID: 'a1', Access: { rf: ['pack'] } };
        vi.spyOn(useUserStore(), 'getValidToken').mockResolvedValue('t');
        vi.spyOn(useRacesStore(), 'loadRaces').mockResolvedValue();
        const shop = useShopStore();
        vi.spyOn(shop, 'fetchSystemProducts').mockImplementation(async () => {
            shop.products = { pack: PACK, other: OTHER };
            shop.productsBySystem = { rf: ['pack', 'other'] };
        });

        const wrapper = mount(ManageRaces, { global: { plugins: [pinia], mocks: { $router: { back: vi.fn() } } } });
        await flushPromises(); await flushPromises();

        const crud = wrapper.findComponent({ name: 'RacesCRUD' });
        expect(crud.props('allowedRaceIds')).toEqual(['p-human', 'p-elf']);
        expect(crud.props('systemProducts').map(p => p.ID)).toEqual(['pack', 'other']);
    });
});
