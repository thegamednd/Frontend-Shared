// The free realm limit applies only to free realms a user's account owns, per gaming
// system. Realms a user has joined as a player or DM never count, and neither do paid
// realms. API-Realms enforces the same rule when a realm is created.

/** The gaming system a realm is listed under, read the same way the realm list reads it. */
export function realmGamingSystemId(realm) {
    const classes = realm?.GamingSystem?.classes;
    if (typeof classes === 'string' && classes) return classes;
    if (classes && typeof classes === 'object' && classes.GamingSystemID) return classes.GamingSystemID;
    return realm?.GamingSystemID || null;
}

export function isFreeRealm(realm) {
    return !realm?.SubscriptionPlan || realm.SubscriptionPlan === 'free';
}

/**
 * Counts the free realms an account owns. With a gaming system ID, only realms in that
 * system count; without one, every system counts.
 */
export function countOwnedFreeRealms(realms, accountId, gamingSystemId) {
    if (!accountId) return 0;
    return (realms || []).filter(realm =>
        realm?.AccountID === accountId
        && isFreeRealm(realm)
        && (!gamingSystemId || realmGamingSystemId(realm) === gamingSystemId)
    ).length;
}
