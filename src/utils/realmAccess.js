/**
 * Who may manage a realm in the UI: its owner or one of its Dungeon Masters.
 * Players may not. This only decides what the app shows and which pages it
 * opens; the API enforces the same rule on every write.
 */

/** True when the user owns the realm (through their account) or is a DM of it. */
export function canManageRealm(realm, userSub, accountId) {
    if (!realm || realm.UserActive === false) return false;
    if (accountId && realm.AccountID === accountId) return true;
    if (!userSub) return false;
    return realm.Players?.[userSub]?.Role === 'DM';
}

/** Pages that exist only to manage a realm. Players are turned away from these. */
export function isRealmManagementPath(path) {
    if (typeof path !== 'string') return false;
    const clean = path.replace(/\/+$/, '');
    return clean === '/account/active-realm'
        || clean === '/account/active-realm/tracker'
        || clean.startsWith('/account/manage-');
}
