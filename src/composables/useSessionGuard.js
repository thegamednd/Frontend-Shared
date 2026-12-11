import { onScopeDispose, ref, watch } from 'vue';
import { useUserStore } from '@shared/stores/user';

const SESSIONS_BASE_URL = import.meta.env.VITE_SESSIONS_API_BASE_URL || import.meta.env.VITE_API_BASE_URL;

const ACTIVITY_AUTO_END_MS = 10 * 60 * 1000;      // 10 minutes
const PAUSE_CHECK_MS = 15 * 60 * 1000;            // 15 minutes
const PAUSE_AUTO_END_MS = 1 * 60 * 60 * 1000;     // 1 hour
const ALERT_TICK_MS = 15 * 1000;                   // voice, then chime 15s later, voice again at 30s
const SILENCE_AUTO_PAUSE_MS = 2 * 60 * 1000;        // 2 minutes
const CHIME_HOLD_MS = 600;                          // chime length
const ALERT_TAIL_MS = 1000;                         // room echo after an alert stops
const CLIP_FALLBACK_MS = 8000;                      // used if a clip's duration isn't known yet

// Spoken alerts (Polly neural voice "Brian")
const ALERT_CLIPS = {
    // "The Lorekeeper is still recording. Is your session still going?"
    activity: new URL('../assets/audio/scribe/session-check.mp3', import.meta.url).href,
    // "You paused the recording 15 minutes ago. Continue recording, or snooze this reminder."
    pause: new URL('../assets/audio/scribe/still-paused.mp3', import.meta.url).href,
    // "The Lorekeeper hasn't heard anything for 30 seconds. Please check your microphone."
    silence: new URL('../assets/audio/scribe/no-audio.mp3', import.meta.url).href,
    // "The Lorekeeper has paused recording, because it couldn't hear anything."
    silencePaused: new URL('../assets/audio/scribe/auto-paused.mp3', import.meta.url).href,
    // "Okay, I hear you now."
    heardAgain: new URL('../assets/audio/scribe/heard-again.mp3', import.meta.url).href,
};

/**
 * Session guard: activity checks, pause idle detection, and tab close protection.
 * @param {Object} opts
 * @param {import('vue').Ref<boolean>} opts.isRecording
 * @param {import('vue').Ref<boolean>} opts.isPaused
 * @param {import('vue').Ref<boolean>} opts.isSilent
 * @param {import('vue').Ref<number>} opts.duration
 * @param {Function} opts.onEndSession - called to end the session
 * @param {Function} opts.onPauseSession - called to pause the session
 * @param {Function} opts.getSessionId - returns current session ID
 * @param {Function} [opts.onBeforeLeave] - called as the browser asks whether
 *   to leave, which is the last chance to save
 * @param {import('vue').Ref<boolean>} [opts.alertPlaying] - set true while an
 *   alert is audible, so the recorder can ignore its own speakers
 */
export function useSessionGuard({
    isRecording,
    isPaused,
    isSilent,
    duration,
    onEndSession,
    onPauseSession,
    getSessionId,
    onBeforeLeave = () => {},
    alertPlaying = ref(false),
}) {
    const showActivityDialog = ref(false);
    const showPauseDialog = ref(false);
    const showSilenceDialog = ref(false);
    const showSilencePausedDialog = ref(false);

    let activityAutoEnd = null;
    let pauseTimer = null;
    let pauseAutoEnd = null;
    let silenceAutoPause = null;
    let soundInterval = null;
    let titleInterval = null;
    let originalTitle = '';
    let alertQuietTimer = null;
    let alertQuietAt = 0;
    let currentClip = null;
    let silenceSpoken = false; // the no-audio warning was actually heard
    const clips = {};

    // --- Alert sound via Web Audio API ---
    function playAlertSound() {
        try {
            const ctx = new AudioContext();
            const gain = ctx.createGain();
            gain.gain.value = 0.3;
            gain.connect(ctx.destination);

            // First tone: 660Hz, 0.2s
            const osc1 = ctx.createOscillator();
            osc1.frequency.value = 660;
            osc1.type = 'sine';
            osc1.connect(gain);
            osc1.start(ctx.currentTime);
            osc1.stop(ctx.currentTime + 0.2);

            // Second tone: 880Hz, 0.2s after a 0.15s gap
            const osc2 = ctx.createOscillator();
            osc2.frequency.value = 880;
            osc2.type = 'sine';
            osc2.connect(gain);
            osc2.start(ctx.currentTime + 0.35);
            osc2.stop(ctx.currentTime + 0.55);

            // Clean up
            osc2.onended = () => ctx.close();
        } catch {
            // Web Audio not available — silently skip
        }
    }

    // --- Spoken alerts ---
    function getClip(key) {
        if (!clips[key]) {
            const audio = new Audio(ALERT_CLIPS[key]);
            audio.preload = 'auto';
            clips[key] = audio;
        }
        return clips[key];
    }

    /**
     * Load the clips and play each one muted for an instant. Call this from a
     * click handler: iOS only lets audio play later if it was started during a
     * user gesture.
     */
    function primeAlerts() {
        for (const key of Object.keys(ALERT_CLIPS)) {
            const audio = getClip(key);
            audio.muted = true;
            try {
                audio
                    .play()
                    .then(() => {
                        audio.pause();
                        audio.currentTime = 0;
                    })
                    .catch(() => {})
                    .finally(() => {
                        audio.muted = false;
                    });
            } catch {
                audio.muted = false;
            }
        }
    }

    // Keep alertPlaying true until ms from now (never shortens an existing hold)
    function holdAlertPlaying(ms) {
        const until = Date.now() + ms;
        if (until <= alertQuietAt) return;
        alertQuietAt = until;
        alertPlaying.value = true;
        clearTimeout(alertQuietTimer);
        alertQuietTimer = setTimeout(() => {
            alertPlaying.value = false;
            alertQuietAt = 0;
        }, ms);
    }

    function playChime() {
        holdAlertPlaying(CHIME_HOLD_MS + ALERT_TAIL_MS);
        playAlertSound();
    }

    function playClip(key) {
        const audio = getClip(key);
        stopClip();
        currentClip = audio;
        audio.currentTime = 0;
        const seconds = Number.isFinite(audio.duration) ? audio.duration : 0;
        holdAlertPlaying(
            (seconds ? seconds * 1000 : CLIP_FALLBACK_MS) + ALERT_TAIL_MS
        );
        try {
            const result = audio.play();
            if (result?.then) {
                result.then(
                    () => {
                        if (key === 'silence') silenceSpoken = true;
                    },
                    () => playChime()
                );
            } else if (key === 'silence') {
                silenceSpoken = true;
            }
        } catch {
            playChime();
        }
    }

    function stopClip() {
        if (currentClip) {
            currentClip.pause();
            currentClip = null;
        }
    }

    // Speak now, chime after 15s, speak again at 30s, and so on
    function startAlertLoop(key) {
        stopAlertLoop();
        let speakNext = false;
        playClip(key);
        soundInterval = setInterval(() => {
            if (speakNext) playClip(key);
            else playChime();
            speakNext = !speakNext;
        }, ALERT_TICK_MS);
    }

    function stopAlertLoop() {
        if (soundInterval) {
            clearInterval(soundInterval);
            soundInterval = null;
        }
        if (currentClip) {
            stopClip();
            // Clip cut short: only the echo tail is left to ignore
            alertQuietAt = 0;
            holdAlertPlaying(ALERT_TAIL_MS);
        }
    }

    // --- Title flashing ---
    function startTitleFlash() {
        stopTitleFlash();
        originalTitle = document.title;
        let toggle = false;
        titleInterval = setInterval(() => {
            document.title = toggle ? originalTitle : '[!] Session Check';
            toggle = !toggle;
        }, 1000);
    }

    function stopTitleFlash() {
        if (titleInterval) {
            clearInterval(titleInterval);
            titleInterval = null;
            if (originalTitle) document.title = originalTitle;
        }
    }

    // --- Show dialog helpers ---
    function showDialog(dialogRef, clipKey) {
        dialogRef.value = true;
        window.focus();
        startAlertLoop(clipKey);
        startTitleFlash();
    }

    function dismissDialog(dialogRef) {
        dialogRef.value = false;
        stopAlertLoop();
        stopTitleFlash();
    }

    // --- Activity check ---
    // Goes by the recorder's own timer, so time spent paused does not count.
    let checkAfterMinutes = 0;
    let checkAtSeconds = Infinity;

    /** How many minutes to record before checking in. Call before recording starts. */
    function setCheckAfter(minutes) {
        checkAfterMinutes = minutes;
    }

    function showActivityCheck() {
        showDialog(showActivityDialog, 'activity');
        // Auto-end after 10 minutes if ignored
        activityAutoEnd = setTimeout(handleEndFromDialog, ACTIVITY_AUTO_END_MS);
    }

    function hideActivityCheck() {
        clearTimeout(activityAutoEnd);
        activityAutoEnd = null;
        if (showActivityDialog.value) dismissDialog(showActivityDialog);
    }

    // --- Pause check ---
    function startPauseTimer(delay = PAUSE_CHECK_MS) {
        clearTimeout(pauseTimer);
        pauseTimer = setTimeout(() => {
            showDialog(showPauseDialog, 'pause');
            // Auto-end after 1 hour if ignored
            pauseAutoEnd = setTimeout(() => {
                dismissDialog(showPauseDialog);
                onEndSession();
            }, PAUSE_AUTO_END_MS);
        }, delay);
    }

    function stopPauseTimer() {
        clearTimeout(pauseTimer);
        pauseTimer = null;
        clearTimeout(pauseAutoEnd);
        pauseAutoEnd = null;
    }

    // --- beforeunload / pagehide ---
    // The browser shows its own "Leave site?" question; its words cannot be changed
    function onBeforeUnload(e) {
        e.preventDefault();
        e.returnValue = true; // older browsers ask only if this is set
        onBeforeLeave();
    }

    function onPageHide() {
        const sessionId = getSessionId();
        // Read, not refreshed: there is no time to wait here, and App.vue keeps it fresh
        const token = useUserStore().user?.auth?.idToken;
        if (!sessionId || !token) return;
        const url = `${SESSIONS_BASE_URL}/sessions/session/${sessionId}/end`;
        const body = duration.value > 0 ? JSON.stringify({ audioDurationSeconds: duration.value }) : '{}';
        try {
            fetch(url, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body,
                keepalive: true,
            });
        } catch {
            // Fire-and-forget
        }
    }

    function attachPageHandlers() {
        window.addEventListener('beforeunload', onBeforeUnload);
        window.addEventListener('pagehide', onPageHide);
    }

    function detachPageHandlers() {
        window.removeEventListener('beforeunload', onBeforeUnload);
        window.removeEventListener('pagehide', onPageHide);
    }

    // --- Dialog action handlers ---

    /** Carry on, and check in again after this many more minutes */
    function handleExtend(minutes) {
        hideActivityCheck();
        checkAtSeconds = duration.value + minutes * 60;
    }

    /** "End Session" from activity dialog */
    function handleEndFromDialog() {
        hideActivityCheck();
        checkAtSeconds = Infinity;
        onEndSession();
    }

    /** "Snooze 15 Minutes" */
    function handleSnoozePause() {
        dismissDialog(showPauseDialog);
        clearTimeout(pauseAutoEnd);
        pauseAutoEnd = null;
        startPauseTimer(PAUSE_CHECK_MS);
    }

    // --- Silence dialog handlers ---

    function stopSilenceTimers() {
        clearTimeout(silenceAutoPause);
        silenceAutoPause = null;
    }

    /** Dismiss the silence dialog (user picked a mic or dismissed) */
    function handleSilenceDismiss() {
        dismissDialog(showSilenceDialog);
        stopSilenceTimers();
    }

    // --- Watchers ---
    watch(isSilent, (silent) => {
        if (!isRecording.value || isPaused.value) return;
        if (silent && !showSilenceDialog.value) {
            silenceSpoken = false;
            showDialog(showSilenceDialog, 'silence');
            // Auto-pause after 2 minutes if user doesn't respond
            silenceAutoPause = setTimeout(() => {
                dismissDialog(showSilenceDialog);
                onPauseSession();
                showSilencePausedDialog.value = true;
                playClip('silencePaused');
            }, SILENCE_AUTO_PAUSE_MS);
        } else if (!silent && showSilenceDialog.value) {
            dismissDialog(showSilenceDialog);
            stopSilenceTimers();
            // Sound came back on its own after the voice warned about it
            if (silenceSpoken) playClip('heardAgain');
            silenceSpoken = false;
        }
    });

    watch(isRecording, (recording) => {
        if (recording) {
            checkAtSeconds = checkAfterMinutes * 60;
            attachPageHandlers();
        } else {
            cleanup();
        }
    });

    watch(duration, (seconds) => {
        if (!isRecording.value || isPaused.value) return;
        if (seconds >= checkAtSeconds && !showActivityDialog.value) showActivityCheck();
    });

    watch(isPaused, (paused) => {
        if (!isRecording.value) return;
        if (paused) {
            // A check cut short comes back when recording resumes
            hideActivityCheck();
            // Dismiss silence dialog if it triggered the pause
            if (showSilenceDialog.value) {
                dismissDialog(showSilenceDialog);
                stopSilenceTimers();
            }
            startPauseTimer();
        } else {
            stopPauseTimer();
            dismissDialog(showPauseDialog);
            showSilencePausedDialog.value = false;
        }
    });

    // --- Cleanup ---
    function cleanup() {
        clearTimeout(activityAutoEnd);
        activityAutoEnd = null;
        checkAtSeconds = Infinity;
        stopPauseTimer();
        stopSilenceTimers();
        stopAlertLoop();
        clearTimeout(alertQuietTimer);
        alertQuietAt = 0;
        alertPlaying.value = false;
        stopTitleFlash();
        detachPageHandlers();
        showActivityDialog.value = false;
        showPauseDialog.value = false;
        showSilenceDialog.value = false;
        showSilencePausedDialog.value = false;
    }

    onScopeDispose(cleanup);

    return {
        showActivityDialog,
        showPauseDialog,
        showSilenceDialog,
        showSilencePausedDialog,
        primeAlerts,
        setCheckAfter,
        handleExtend,
        handleEndFromDialog,
        handleSnoozePause,
        handleSilenceDismiss,
        cleanup,
    };
}
