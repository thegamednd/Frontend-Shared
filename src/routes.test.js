import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { nextTick, reactive } from 'vue';

const user = reactive({ loaded: false });
const realm = reactive({ loaded: false, activeRealmId: 'old', setActiveRealm: vi.fn(async () => {}) });

vi.mock('@shared/stores/user', () => ({ useUserStore: () => user }));
vi.mock('@shared/stores/realm', () => ({ useRealmStore: () => realm }));
vi.mock('@shared/stores/account', () => ({ useAccountStore: () => ({ loaded: true }) }));
vi.mock('@shared/composables/useGoogleAnalytics', () => ({ trackPageView: () => {} }));

const { createRealmGuard } = await import('./routes.js');

const reload = vi.fn();
const makeGuard = () => {
    let guard;
    createRealmGuard({ afterEach: () => {}, beforeEach: (fn) => { guard = fn; } }, { reload });
    return async (query = {}) => {
        const next = vi.fn();
        await guard({ path: '/', query, meta: {} }, {}, next);
        return next;
    };
};
const signIn = async () => {
    user.loaded = true;
    realm.loaded = true;
    await nextTick();
};

describe('opening a realm from an emailed link', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        sessionStorage.clear();
        user.loaded = false;
        realm.loaded = false;
        realm.activeRealmId = 'old';
        reload.mockReset();
        realm.setActiveRealm.mockReset().mockResolvedValue(undefined);
    });
    afterEach(() => vi.useRealTimers());

    it('opens the realm for someone already signed in, and drops it from the address', async () => {
        await signIn();
        const next = await makeGuard()({ realm: 'r1', tab: 'x' });
        expect(realm.setActiveRealm).toHaveBeenCalledWith('r1');
        expect(next).toHaveBeenCalledWith({ path: '/', query: { tab: 'x' }, replace: true });
    });

    it('opens the linked realm when signing in takes longer than ten seconds', async () => {
        const visit = makeGuard()({ realm: 'r1' });
        await vi.advanceTimersByTimeAsync(60_000);
        await visit;
        expect(realm.setActiveRealm).not.toHaveBeenCalled();
        await signIn();
        expect(realm.setActiveRealm).toHaveBeenCalledTimes(1);
        expect(realm.setActiveRealm).toHaveBeenCalledWith('r1');
    });

    it('opens the linked realm after a sign-in that leaves the site, as Google does', async () => {
        const visit = makeGuard()({ realm: 'r1' });
        await vi.advanceTimersByTimeAsync(1_000);
        // The page is replaced here: a new guard starts with no ?realm= in the address.
        const returned = makeGuard();
        await returned({});
        realm.setActiveRealm.mockClear();
        await signIn();
        expect(realm.setActiveRealm).toHaveBeenCalledWith('r1');
        await vi.advanceTimersByTimeAsync(20_000);
        await visit;
    });

    it('reloads after a late switch so no page keeps showing the previous realm', async () => {
        const visit = makeGuard()({ realm: 'r1' });
        await vi.advanceTimersByTimeAsync(20_000);
        await visit;
        await signIn();
        await vi.advanceTimersByTimeAsync(0);
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it('does not reload when the linked realm was already the active one', async () => {
        realm.activeRealmId = 'r1';
        const visit = makeGuard()({ realm: 'r1' });
        await vi.advanceTimersByTimeAsync(20_000);
        await visit;
        await signIn();
        await vi.advanceTimersByTimeAsync(0);
        expect(realm.setActiveRealm).toHaveBeenCalledWith('r1');
        expect(reload).not.toHaveBeenCalled();
    });

    it('opens the linked realm only once', async () => {
        await signIn();
        const go = makeGuard();
        await go({ realm: 'r1' });
        await go({});
        await makeGuard()({});
        await nextTick();
        expect(realm.setActiveRealm).toHaveBeenCalledTimes(1);
    });
});
