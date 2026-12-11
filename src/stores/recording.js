import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { defineStore } from 'pinia';
import { useAudioRecorder } from '@shared/composables/useAudioRecorder';
import { useSessionGuard } from '@shared/composables/useSessionGuard';
import { useScribeStore } from '@shared/stores/scribe';
import { useUserStore } from '@shared/stores/user';

const NAME = 'realmforge-scribe-recording';

/**
 * Take the lock that lets one tab record at a time. The browser frees it when
 * the tab goes, however it goes.
 * @returns {Promise<Function|null>} lets go of it; null if another tab has it
 */
function takeLock() {
    if (!navigator.locks) return Promise.resolve(() => {});
    return new Promise((resolve, reject) => {
        navigator.locks
            .request(NAME, { ifAvailable: true }, (lock) => {
                if (!lock) return resolve(null);
                return new Promise((release) => resolve(release));
            })
            .catch(reject);
    });
}

/**
 * The session being recorded, wherever on the site the person is.
 *
 * The recorder lives here and not on the Scribe page, so moving between pages
 * does not stop it. It belongs to the tab that started it and cannot move to
 * another, so the other tabs get a copy of `view` over a BroadcastChannel and
 * send their button presses back. Tabs on another RealmForge subdomain are on
 * their own: locks and channels do not cross between them.
 */
export const useRecordingStore = defineStore('recording', () => {
    const scribeStore = useScribeStore();
    const userStore = useUserStore();

    // True while a spoken alert or chime is playing, so the mic doesn't count it as sound
    const alertPlaying = ref(false);
    const recorder = useAudioRecorder({ ignoreLevel: alertPlaying });
    const guard = useSessionGuard({
        isRecording: recorder.isRecording,
        isPaused: recorder.isPaused,
        isSilent: recorder.isSilent,
        duration: recorder.duration,
        onEndSession: () => perform('end'),
        onPauseSession: recorder.pauseRecording,
        getSessionId: () => sessionId.value,
        onBeforeLeave: recorder.flush,
        alertPlaying,
    });

    const sessionId = ref(null); // the session this tab is recording
    const isEnding = ref(false);
    const chunksUploaded = ref(0);
    const error = ref(null); // why the last recording did not start or end
    const elsewhere = shallowRef(null); // another tab's view
    const uploads = new Set();
    let release = null;
    let ending = null;

    const dialog = computed(() => {
        if (guard.showActivityDialog.value) return 'activity';
        if (guard.showSilenceDialog.value) return 'silence';
        if (guard.showPauseDialog.value) return 'pause';
        if (guard.showSilencePausedDialog.value) return 'silencePaused';
        return null;
    });

    const here = computed(
        () =>
            sessionId.value && {
                sessionId: sessionId.value,
                duration: recorder.duration.value,
                isPaused: recorder.isPaused.value,
                isEnding: isEnding.value,
                chunksUploaded: chunksUploaded.value,
                isUploading: scribeStore.uploading,
                error: recorder.error.value,
                dialog: dialog.value,
            }
    );
    const isHere = computed(() => Boolean(here.value));
    /** What is being recorded, in this tab or another. Null when nothing is. */
    const view = computed(() => here.value || elsewhere.value);

    // --- The other tabs ---
    const channel =
        typeof BroadcastChannel === 'undefined'
            ? null
            : new BroadcastChannel(NAME);
    const say = (message) => channel?.postMessage(message);
    const sayView = () => say({ type: 'view', view: here.value });
    let watchingLock = false;

    // The lock comes free when the recording tab is gone, even if it crashed
    // and could not say so.
    async function forgetWhenGone() {
        if (watchingLock || !navigator.locks) return;
        watchingLock = true;
        try {
            await navigator.locks.request(NAME, { mode: 'shared' }, () => {
                elsewhere.value = null;
            });
        } finally {
            watchingLock = false;
        }
    }

    if (channel) {
        channel.onmessage = ({ data }) => {
            if (data.type === 'view' && !isHere.value) {
                elsewhere.value = data.view;
                if (data.view) forgetWhenGone();
            } else if (data.type === 'hello' && isHere.value) {
                sayView();
            } else if (data.type === 'do' && isHere.value) {
                perform(data.action, data.value);
            }
        };
        watch(here, sayView);
        say({ type: 'hello' });
    }

    // --- Recording ---
    function upload(blob, chunkIndex) {
        const sent = scribeStore
            .uploadChunk(sessionId.value, chunkIndex, blob)
            .then(() => {
                chunksUploaded.value++;
            })
            .catch((err) => {
                console.error('Failed to upload chunk:', err);
            })
            .finally(() => uploads.delete(sent));
        uploads.add(sent);
    }

    function letGo() {
        sessionId.value = null;
        isEnding.value = false;
        release?.();
        release = null;
    }

    const explain = (err) => err.response?.data?.message || err.message;

    /** Start a session and record it, checking in after `checkMinutes`. Call primeAlerts from the click first. */
    async function start({ deviceId, checkMinutes }) {
        const free = isHere.value ? null : await takeLock();
        if (!free) {
            error.value = 'A session is already being recorded.';
            throw new Error(error.value);
        }
        release = free;
        error.value = null;
        try {
            const session = await scribeStore.startSession(
                userStore.fullName || userStore.firstName || userStore.user?.username || 'Unknown'
            );
            chunksUploaded.value = 0;
            sessionId.value = session.sessionId;
            guard.setCheckAfter(checkMinutes);
            recorder.onChunkReady(upload);
            await recorder.startRecording(deviceId);
        } catch (err) {
            error.value = explain(err);
            letGo();
            throw err;
        }
    }

    async function finish() {
        const id = sessionId.value;
        isEnding.value = true;
        try {
            // The last chunk is ready, and so on its way, once this resolves
            await recorder.stopRecording();
            await Promise.all(uploads);
            const seconds = recorder.duration.value;
            await scribeStore.endSession(
                id,
                seconds > 0 ? { audioDurationSeconds: seconds } : undefined
            );
            if (scribeStore.currentSession?.sessionId === id) {
                await scribeStore.getSession(id);
            }
        } catch (err) {
            error.value = explain(err);
            throw err;
        } finally {
            letGo();
        }
    }

    function endHere() {
        ending ??= finish().finally(() => {
            ending = null;
        });
        return ending;
    }

    /** Stop at once, for when the person is already signed out and nothing can be saved. */
    async function abandon() {
        if (!isHere.value) return;
        isEnding.value = true;
        await recorder.stopRecording();
        letGo();
    }

    // The recorder gave up on its own: save what there is
    watch(recorder.isRecording, (recording) => {
        if (!recording && isHere.value && !isEnding.value) perform('end');
    });

    // --- Buttons, from this tab or another ---
    const actions = {
        pause: () => recorder.pauseRecording(),
        resume: () => recorder.resumeRecording(),
        end: () => endHere(),
        extend: (minutes) => guard.handleExtend(minutes),
        snooze: () => guard.handleSnoozePause(),
        dismissSilence: () => {
            guard.handleSilenceDismiss();
            recorder.resetSilenceDetection();
        },
        switchMic: async (deviceId) => {
            // Dismissed first, or the fresh start would pass for sound coming back
            guard.handleSilenceDismiss();
            try {
                await recorder.switchMicrophone(deviceId);
            } finally {
                recorder.resetSilenceDetection(); // warns again if this one is silent too
            }
        },
    };

    async function perform(action, value) {
        try {
            await actions[action]?.(value);
        } catch (err) {
            console.error(`Recording: ${action} failed:`, err);
        }
    }

    const press = (action) => (value) => {
        if (isHere.value) perform(action, value);
        else say({ type: 'do', action, value });
    };

    /** End the recording. Resolves once it is over, in whichever tab it ran. */
    function end() {
        if (isHere.value) return endHere();
        if (!elsewhere.value) return Promise.resolve();
        say({ type: 'do', action: 'end' });
        return new Promise((resolve) => {
            const stop = watch(view, (now) => {
                if (now) return;
                stop();
                resolve();
            });
        });
    }

    onScopeDispose(() => {
        release?.();
        channel?.close();
    });

    return {
        view,
        isHere,
        error,
        primeAlerts: guard.primeAlerts,
        /** The mic's level, 0 to 1. Only for this tab's own recording: it changes too often to share. */
        level: recorder.audioLevel,
        start,
        end,
        abandon,
        pause: press('pause'),
        resume: press('resume'),
        extend: press('extend'),
        snooze: press('snooze'),
        dismissSilence: press('dismissSilence'),
        switchMic: press('switchMic'),
    };
});
