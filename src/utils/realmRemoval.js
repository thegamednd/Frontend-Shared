/**
 * Inactive free realms are removed after six months unused. The daily task
 * stores the countdown on the realm as InactivityPolicy; a visit by any member
 * cancels it on the task's next run.
 */

/**
 * The date a realm is due to be removed, or null when no removal is pending.
 * A visit by this user after the countdown started means it will be cancelled,
 * so that counts as "not pending" even though the policy is still stored.
 */
export function realmRemovalDate(realm) {
    const policy = realm?.InactivityPolicy;
    if (!policy?.DeleteAt) return null;
    const deleteAt = Date.parse(policy.DeleteAt);
    if (Number.isNaN(deleteAt)) return null;

    const visited = Date.parse(realm.LastAccessedAt || '');
    const countedFrom = Date.parse(policy.LastActive || '');
    if (!Number.isNaN(visited) && !Number.isNaN(countedFrom) && visited > countedFrom) return null;

    return new Date(deleteAt);
}

/** "January 6, 2027". Removal dates are UTC midnights, as in the notice emails. */
export function formatRemovalDate(date) {
    if (!date) return '';
    return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** "June 2" or "June 2, 2025" for a last-opened timestamp; '' when unknown. */
export function formatLastOpened(iso, now = new Date()) {
    const ms = Date.parse(iso || '');
    if (Number.isNaN(ms)) return '';
    const date = new Date(ms);
    const options = { month: 'long', day: 'numeric' };
    if (date.getFullYear() !== now.getFullYear()) options.year = 'numeric';
    return date.toLocaleDateString('en-US', options);
}
