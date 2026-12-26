import { watch } from 'vue';
import { features } from '@shared/config/features';
import { trackPageView } from '@shared/composables/useGoogleAnalytics';
import { useRealmStore } from '@shared/stores/realm';
import { useUserStore } from '@shared/stores/user';
import { useAccountStore } from '@shared/stores/account';
import { isRealmManagementPath } from '@shared/utils/realmAccess';

export const sharedRoutes = [
    {
        path: '/account',
        name: 'Account',
        component: () => import('@shared/views/account/Account.vue'),
    },
    {
        path: '/account/invitations',
        name: 'AccountInvitations',
        component: () => import('@shared/views/account/AccountInvitations.vue'),
    },
    {
        path: '/account/settings',
        name: 'AccountSettings',
        component: () => import('@shared/views/account/AccountSettings.vue'),
    },
    {
        path: '/patreon/callback',
        name: 'PatreonCallback',
        component: () => import('@shared/views/patreon/OAuthCallback.vue'),
    },
    {
        path: '/account/active-realm',
        name: 'ActiveRealmDetails',
        component: () => import('@shared/views/account/ActiveRealmDetails.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/account/active-realm/sessions',
        name: 'Sessions',
        component: () => import('@shared/views/account/Sessions.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/account/active-realm/tracker',
        name: 'TrackerSettings',
        component: () => import('@shared/views/account/TrackerSettings.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/realm/create',
        name: 'RealmCreate',
        component: () => import('@shared/views/RealmCreate.vue'),
    },
    {
        path: '/moon',
        name: 'Moon',
        component: () => import('@shared/views/Moon.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/gallery',
        name: 'Gallery',
        component: () => import('@shared/views/members/Gallery.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/gallery/add',
        name: 'MemberAdd',
        component: () => import('@shared/views/members/MemberAdd.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/gallery/factions',
        name: 'Factions',
        component: () => import('@shared/views/members/Factions.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/gallery/factions/add',
        name: 'FactionAdd',
        component: () => import('@shared/views/members/FactionForm.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/gallery/factions/:id/edit',
        name: 'FactionEdit',
        component: () => import('@shared/views/members/FactionForm.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/gallery/factions/:id',
        name: 'Faction',
        component: () => import('@shared/views/members/Faction.vue'),
        props: true,
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/gallery/:id',
        name: 'Member',
        component: () => import('@shared/views/members/Member.vue'),
        props: true,
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/gallery/edit/:id',
        name: 'MemberEdit',
        component: () => import('@shared/views/members/MemberEdit.vue'),
        props: true,
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/dynasties',
        name: 'Dynasties',
        component: () => import('@shared/views/dynasties/DynastiesList.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/dynasties/advance',
        name: 'DynastyAdvance',
        component: () => import('@shared/views/dynasties/DynastyAdvance.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/dynasties/scandals',
        name: 'DynastyScandals',
        component: () => import('@shared/views/dynasties/DynastyScandals.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/dynasties/house/:houseId',
        name: 'DynastyHouse',
        component: () => import('@shared/views/dynasties/DynastyHouse.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/dynasties/house/:houseId/history',
        name: 'DynastyHistory',
        component: () => import('@shared/views/dynasties/DynastyHistory.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/dynasties/person/:personId',
        name: 'DynastyPerson',
        component: () => import('@shared/views/dynasties/DynastyPerson.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/rooms/add',
        name: 'AddRoom',
        component: () => import('@shared/views/AddRoom.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/rooms/:path',
        name: 'Room',
        component: () => import('@shared/views/Room.vue'),
        props: true,
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/rooms/:path/edit',
        name: 'EditRoom',
        component: () => import('@shared/views/EditRoom.vue'),
        props: true,
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/rooms/:path/add-content',
        name: 'AddContent',
        component: () => import('@shared/views/AddContent.vue'),
        props: true,
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/rooms/:pathMatch(.*)/add-content',
        name: 'AddChildContent',
        component: () => import('@shared/views/AddContent.vue'),
        props: route => {
            const pathMatch = route.params.pathMatch;
            const pathParts = pathMatch.split('/');
            const roomPath = pathParts[0];
            const parentPath = pathMatch;
            return { roomPath, parentPath, isChildContent: true };
        },
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/rooms/:pathMatch(.*)/edit-content',
        name: 'EditContent',
        component: () => import('@shared/views/EditContent.vue'),
        props: route => {
            const pathMatch = route.params.pathMatch;
            const pathParts = pathMatch.split('/');
            const roomPath = pathParts[0];
            const contentPath = pathParts.slice(1).join('/');
            const fullContentPath = `/${pathMatch}`;
            return { roomPath, contentName: contentPath, fullContentPath };
        },
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/rooms/:pathMatch(.*)',
        name: 'ContentArticle',
        component: () => import('@shared/views/ContentArticle.vue'),
        props: route => {
            const pathMatch = route.params.pathMatch;
            const pathParts = pathMatch.split('/');
            const roomPath = pathParts[0];
            const contentPath = pathParts.slice(1).join('/');
            const fullContentPath = `/${pathMatch}`;
            return { roomPath, contentName: contentPath, fullContentPath };
        },
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/reports',
        name: 'Reports',
        component: () => import('@shared/views/Reports.vue'),
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/reports/report/:id',
        name: 'ReportView',
        component: () => import('@shared/views/Reports.vue'),
        props: true,
        meta: { requiresActiveRealm: true }
    },
    {
        path: '/reports/:id',
        name: 'ReportViewLegacy',
        component: () => import('@shared/views/Reports.vue'),
        props: true,
        meta: { requiresActiveRealm: true }
    },
    ...(features.hasMaps ? [
        {
            path: '/maps',
            name: 'Maps',
            component: () => import('@shared/views/Maps.vue'),
            meta: { requiresActiveRealm: true }
        },
        {
            path: '/account/manage-maps',
            name: 'ManageMaps',
            component: () => import('@shared/views/account/ManageMaps.vue'),
            meta: { requiresActiveRealm: true }
        },
    ] : []),
];

// The realm an emailed link asked for, kept until it has been opened. It is in
// sessionStorage because signing in with Google leaves the site and comes back.
const PENDING_REALM_KEY = 'realmforge.pendingRealm';

/** Reads the waiting realm id and forgets it, so a link is only followed once. */
function takePendingRealm() {
    const realmId = sessionStorage.getItem(PENDING_REALM_KEY);
    sessionStorage.removeItem(PENDING_REALM_KEY);
    return realmId;
}

/**
 * Opens the waiting realm once the user has signed in and their realms have
 * loaded, however long that takes. By then the app has started on the user's
 * last realm, so a switch is followed by a reload.
 */
function openPendingRealmAfterSignIn(reload) {
    const userStore = useUserStore();
    const realmStore = useRealmStore();
    const stop = watch(() => userStore.loaded && realmStore.loaded, async (ready) => {
        if (!ready) return;
        stop();
        const realmId = takePendingRealm();
        if (!realmId) return;
        const previous = realmStore.activeRealmId;
        try {
            await realmStore.setActiveRealm(realmId);
            if (previous !== realmId) reload();
        } catch (err) {
            console.error('Failed to set realm from deep link:', err);
        }
    });
}

/**
 * Shared beforeEach guard for realm deep-linking and active realm checks.
 * Call this from each app's router.beforeEach.
 */
export function createRealmGuard(router, { reload = () => window.location.reload() } = {}) {
    // Track page views in Google Analytics after each navigation
    router.afterEach((to) => {
        trackPageView(to.fullPath, to.meta?.title || document.title);
    });
    let realmDeepLinkHandled = false;

    router.beforeEach(async (to, from, next) => {
        // Handle ?realm=<realmId> deep-link
        if (!realmDeepLinkHandled && to.query.realm) {
            realmDeepLinkHandled = true;
            sessionStorage.setItem(PENDING_REALM_KEY, String(to.query.realm));
            const realmStore = useRealmStore();
            const userStore = useUserStore();

            let attempts = 0;
            while ((!userStore.loaded || !realmStore.loaded) && attempts < 100) {
                await new Promise(resolve => setTimeout(resolve, 100));
                attempts++;
            }

            if (userStore.loaded && realmStore.loaded) {
                try {
                    await realmStore.setActiveRealm(takePendingRealm());
                } catch (err) {
                    console.error('Failed to set realm from deep link:', err);
                }
            } else {
                openPendingRealmAfterSignIn(reload);
            }

            const { realm, ...otherQuery } = to.query;
            next({ path: to.path, query: otherQuery, replace: true });
            return;
        }

        // Back from a sign-in that left the site: the link is no longer in the address.
        if (!realmDeepLinkHandled && sessionStorage.getItem(PENDING_REALM_KEY)) {
            realmDeepLinkHandled = true;
            openPendingRealmAfterSignIn(reload);
        }

        const managerOnly = isRealmManagementPath(to.path);

        if (to.meta.requiresActiveRealm || managerOnly) {
            const userStore = useUserStore();
            const realmStore = useRealmStore();

            if (!userStore.loaded) {
                let attempts = 0;
                const maxAttempts = 100;
                while (!userStore.loaded && attempts < maxAttempts) {
                    await new Promise(resolve => setTimeout(resolve, 100));
                    attempts++;
                }
                if (!userStore.loaded) {
                    console.warn('User store failed to load within timeout. Redirecting to /account');
                    next('/account');
                    return;
                }
            }

            if (!realmStore.loaded) {
                let attempts = 0;
                const maxAttempts = 100;
                while (!realmStore.loaded && attempts < maxAttempts) {
                    await new Promise(resolve => setTimeout(resolve, 100));
                    attempts++;
                }
                if (!realmStore.loaded) {
                    console.warn('Realm store failed to load within timeout. Redirecting to /account');
                    next('/account');
                    return;
                }
            }

            if (!realmStore.activeRealm) {
                if (realmStore.arRealms.length === 0) {
                    next('/account');
                    return;
                }

                try {
                    const firstRealm = realmStore.arRealms[0];
                    await realmStore.setActiveRealm(firstRealm.RealmID);
                    if (!realmStore.activeRealm) {
                        console.warn('Failed to set active realm. Redirecting to /account');
                        next('/account');
                        return;
                    }
                } catch (error) {
                    console.error('Error setting active realm:', error);
                    next('/account');
                    return;
                }
            }

            // Realm management pages are for the realm's owner and its Dungeon
            // Masters (and platform administrators). A player is sent back to
            // the Account page. The API refuses their writes as well; this
            // keeps them from landing on a page they cannot use.
            if (managerOnly) {
                // Ownership is read from the account, which loads alongside the
                // realms. Wait for it, or an owner reloading the page would be
                // mistaken for a player.
                const accountStore = useAccountStore();
                let attempts = 0;
                while (!accountStore.loaded && attempts < 100) {
                    await new Promise(resolve => setTimeout(resolve, 100));
                    attempts++;
                }
            }
            if (managerOnly && !(userStore.isOwner || userStore.isDM || userStore.isAdministrator)) {
                next('/account');
                return;
            }
        }

        next();
    });
}
