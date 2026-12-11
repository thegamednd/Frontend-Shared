import { onMounted, onUnmounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useRecordingStore } from '@shared/stores/recording';
import { useUserStore } from '@shared/stores/user';
import { followInternalLinks } from '@shared/utils/internalLinks';

/**
 * What an app's App.vue does so a Scribe recording lasts while the person moves
 * around the site. App.vue also shows <RecordingDialogs />, and its header a
 * <RecordingBar />.
 */
export function useRecordingShell() {
    const recording = useRecordingStore();
    const userStore = useUserStore();
    const router = useRouter();
    let stopLinks = null;

    onMounted(() => { stopLinks = followInternalLinks(router); });
    onUnmounted(() => stopLinks?.());

    // Exit ends a recording first; this is for a sign-in that expired
    watch(() => userStore.isAuthenticated, (signedIn) => {
        if (!signedIn) recording.abandon();
    });
}
