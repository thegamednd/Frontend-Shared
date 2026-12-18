import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';

vi.mock('@shared/config/features', () => ({ features: { hasClasses: true, hasRaces: true } }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }), useRoute: () => ({ params: {} }) }));
vi.mock('@shared/stores/character', () => ({
    useCharacterStore: () => ({
        loaded: true,
        default: { Name: { val: '' }, Group: { val: null }, Bio: { val: '' } },
        arSortedGroups: [],
        createCharacter: vi.fn(async () => ({ ID: 'c1' })),
    }),
}));
vi.mock('@shared/stores/realm', () => ({
    useRealmStore: () => ({
        isOwner: true, isRealmDM: false, isPaidTier: true,
        activeRealmId: 'r1', activeRealmRacesSystemId: 'rf', activeRealmClassesSystemId: 'rf',
    }),
}));
vi.mock('@shared/stores/user', () => ({
    useUserStore: () => ({ loaded: true, userSub: 'u1', activeRealmId: 'r1', realmUsers: [] }),
}));
vi.mock('@shared/stores/faction', () => ({
    useFactionStore: () => ({ loadFactions: vi.fn(), arFactionsAZ: [], loaded: true }),
}));
vi.mock('@shared/utils/api', () => ({ default: { get: vi.fn(async () => ({ data: [] })), post: vi.fn(), put: vi.fn() } }));
vi.mock('@shared/components/cms/InlineEditor.vue', () => ({
    default: { name: 'InlineEditor', props: ['modelValue'], template: '<div />' },
}));

let RACES = [];
let ACCESS = {};
// @/stores/races and @/stores/classes both resolve to one host-app stub (vitest.config.js), so one mock serves both.
vi.mock('@/stores/races', () => ({
    useRacesStore: () => ({ loaded: true, init: async () => undefined, get getSortedRaces() { return RACES; } }),
    useClassesStore: () => ({ loaded: true, init: async () => undefined, getSortedClasses: [] }),
}));
vi.mock('@shared/stores/account', () => ({ useAccountStore: () => ({ get access() { return ACCESS; } }) }));
const fetchSystemProducts = vi.fn(async () => undefined);
vi.mock('@shared/stores/shop', () => ({
    useShopStore: () => ({
        fetchSystemProducts,
        getProductsBySystemId: (id) => (id === 'rf'
            ? [{ ID: 'pack', Name: 'Races of The Game', Price: 3.99, Items: [{ Type: 'Races', IDs: ['p-human', 'p-elf'] }] }]
            : []),
    }),
}));

import MemberAdd from './MemberAdd.vue';

const REPLACED_BY = { RaceID: 'p-human', RaceName: 'Human', PackageID: 'pack', PackageName: 'Races of The Game' };

async function raceOptions() {
    const w = mount(MemberAdd);
    await flushPromises(); await flushPromises();
    const picker = w.findAllComponents({ name: 'VueMultiselect' }).find(c => c.props('placeholder') === 'Select races');
    return { w, picker, names: () => picker.props('options').map(r => `${r.ID}:${r.RaceName}`) };
}

beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    ACCESS = {};
});

describe('MemberAdd race picker', () => {
    it('leaves out disabled races, so a pack realm offers one Human', async () => {
        RACES = [
            { ID: 'p-elf', RaceName: 'Elf' },
            { ID: 'free-human', RaceName: 'Human', IsDisabled: true, ReplacedBy: REPLACED_BY },
            { ID: 'p-human', RaceName: 'Human' },
            { ID: 'men', RaceName: 'Men', RealmID: 'r1', IsDisabled: true, ReplacedBy: REPLACED_BY },
        ];
        const { names } = await raceOptions();
        expect(names()).toEqual(['p-elf:Elf', 'p-human:Human']);
    });

    it('keeps a disabled race once it is chosen', async () => {
        RACES = [{ ID: 'p-elf', RaceName: 'Elf' }, { ID: 'd', RaceName: 'Dwarf', IsDisabled: true }];
        const { picker, names } = await raceOptions();
        expect(names()).toEqual(['p-elf:Elf']);
        picker.vm.$emit('update:modelValue', [RACES[1]]);
        await flushPromises();
        expect(names()).toEqual(['d:Dwarf', 'p-elf:Elf']);
    });

    it('offers the free Human to a pack owner in a realm with the pack off', async () => {
        ACCESS = { rf: { Races: ['p-human', 'p-elf'] } };
        RACES = [{ ID: 'free-human', RaceName: 'Human' }, { ID: 'mine', RaceName: 'Goblin', RealmID: 'r1' }];
        const { names } = await raceOptions();
        expect(fetchSystemProducts).toHaveBeenCalledWith('rf', false, { source: 'realm-create' });
        expect(names()).toEqual(['mine:Goblin', 'free-human:Human']);
    });

    it('still applies the account filter to races a product covers', async () => {
        ACCESS = { rf: { Races: ['p-human'] } };
        RACES = [{ ID: 'p-elf', RaceName: 'Elf' }, { ID: 'p-human', RaceName: 'Human' }];
        const { names } = await raceOptions();
        expect(names()).toEqual(['p-human:Human']);
    });
});
