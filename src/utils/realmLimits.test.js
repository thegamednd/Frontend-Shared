import { describe, it, expect } from 'vitest';
import { countOwnedFreeRealms } from './realmLimits.js';

const RF = '80780e6c-c5dd-40fa-a39f-dbb0aac2f476';
const TG = '6c55cf38-7bb2-4e10-a98f-e688c1af48b3';
const ME = 'acct-me';

const realm = (overrides = {}) => ({
    RealmID: `r-${Math.random()}`,
    AccountID: ME,
    SubscriptionPlan: 'free',
    GamingSystemID: RF,
    GamingSystem: { classes: RF },
    ...overrides,
});

describe('countOwnedFreeRealms', () => {
    it('counts free realms the account owns', () => {
        expect(countOwnedFreeRealms([realm(), realm()], ME, RF)).toBe(2);
    });

    it('ignores realms the user only belongs to', () => {
        const joined = [realm({ AccountID: 'acct-a' }), realm({ AccountID: 'acct-b' }), realm({ AccountID: 'acct-c' })];
        expect(countOwnedFreeRealms(joined, ME, RF)).toBe(0);
    });

    it('ignores paid realms the account owns', () => {
        expect(countOwnedFreeRealms([realm({ SubscriptionPlan: 'standard' }), realm()], ME, RF)).toBe(1);
    });

    it('treats a realm with no plan as free', () => {
        expect(countOwnedFreeRealms([realm({ SubscriptionPlan: undefined })], ME, RF)).toBe(1);
    });

    it('counts only realms in the given gaming system', () => {
        const realms = [realm(), realm({ GamingSystemID: TG, GamingSystem: { classes: TG } })];
        expect(countOwnedFreeRealms(realms, ME, RF)).toBe(1);
    });

    it('reads the system from classes the same way the realm list does', () => {
        const realms = [
            realm({ GamingSystem: { classes: { GamingSystemID: RF, EnabledClassIds: [] } } }),
            realm({ GamingSystem: { classes: { EnabledClassIds: [] } } }),
            realm({ GamingSystem: undefined }),
        ];
        expect(countOwnedFreeRealms(realms, ME, RF)).toBe(3);
    });

    it('counts across systems when no gaming system is given', () => {
        const realms = [realm(), realm({ GamingSystemID: TG, GamingSystem: { classes: TG } })];
        expect(countOwnedFreeRealms(realms, ME)).toBe(2);
    });

    it('returns 0 without an account', () => {
        expect(countOwnedFreeRealms([realm()], undefined, RF)).toBe(0);
        expect(countOwnedFreeRealms(undefined, ME, RF)).toBe(0);
    });
});
