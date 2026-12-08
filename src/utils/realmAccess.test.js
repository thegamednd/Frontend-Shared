import { describe, it, expect } from 'vitest';
import { canManageRealm, isRealmManagementPath } from './realmAccess.js';

const realm = {
    RealmID: 'r1',
    AccountID: 'acc-owner',
    Players: {
        'user-dm': { UserID: 'user-dm', Role: 'DM', Active: true },
        'user-player': { UserID: 'user-player', Role: 'Player', Active: true },
        'user-norole': { UserID: 'user-norole', Active: true }
    }
};

describe('canManageRealm', () => {
    it('lets the owner manage', () => {
        expect(canManageRealm(realm, 'user-owner', 'acc-owner')).toBe(true);
    });

    it('lets a Dungeon Master manage', () => {
        expect(canManageRealm(realm, 'user-dm', 'acc-other')).toBe(true);
    });

    it('refuses a player, with or without a role value', () => {
        expect(canManageRealm(realm, 'user-player', 'acc-other')).toBe(false);
        expect(canManageRealm(realm, 'user-norole', 'acc-other')).toBe(false);
    });

    it('refuses someone who is not in the realm', () => {
        expect(canManageRealm(realm, 'stranger', 'acc-other')).toBe(false);
        expect(canManageRealm(realm, undefined, undefined)).toBe(false);
        expect(canManageRealm(null, 'user-dm', 'acc-owner')).toBe(false);
    });

    it('does not match a missing account id against a realm without one', () => {
        expect(canManageRealm({ Players: {} }, 'user-player', undefined)).toBe(false);
    });

    it('refuses a member who has been deactivated in the realm', () => {
        expect(canManageRealm({ ...realm, UserActive: false }, 'user-dm', 'acc-other')).toBe(false);
    });
});

describe('isRealmManagementPath', () => {
    it('covers the realm home, tracker settings and the content manage pages', () => {
        for (const path of ['/account/active-realm', '/account/active-realm/', '/account/active-realm/tracker', '/account/manage-classes', '/account/manage-maps']) {
            expect(isRealmManagementPath(path)).toBe(true);
        }
    });

    it('leaves the account page and player-facing pages alone', () => {
        for (const path of ['/account', '/account/invitations', '/account/settings', '/account/active-realm/sessions', '/', '/maps', undefined]) {
            expect(isRealmManagementPath(path)).toBe(false);
        }
    });
});
