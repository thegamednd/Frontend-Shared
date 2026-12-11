import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';

vi.mock('@shared/utils/api', () => ({ default: {} }));

import { useSessionGuard } from '@shared/composables/useSessionGuard';
import { useUserStore } from '@shared/stores/user';

const MINUTE = 60 * 1000;
let scope;
let s;
let played; // clip names, in play order
let playRejects;

class FakeAudio {
    constructor(src) { this.src = src; this.duration = 5; this.muted = false; }
    play() {
        if (!this.muted) played.push(this.src.split('/').pop());
        return playRejects ? Promise.reject(new Error('blocked')) : Promise.resolve();
    }
    pause() {}
}

beforeEach(async () => {
    vi.useFakeTimers();
    setActivePinia(createPinia());
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('Audio', FakeAudio);
    played = [];
    playRejects = false;
    vi.stubGlobal('fetch', vi.fn(async () => ({})));
    window.focus = () => {};
    s = {
        isRecording: ref(false), isPaused: ref(false), isSilent: ref(false), duration: ref(0),
        alertPlaying: ref(false), onEndSession: vi.fn(), onPauseSession: vi.fn(),
    };
    scope = effectScope();
    s.guard = scope.run(() => useSessionGuard({ ...s, getSessionId: () => 's1' }));
    s.guard.setCheckAfter(45);
    s.isRecording.value = true;
    await nextTick();
});
afterEach(() => {
    scope.stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});
const recordTo = async (minutes) => {
    s.duration.value = minutes * 60;
    await nextTick();
};

describe('the check-in question', () => {
    it('comes at the chosen length, and again after an extension', async () => {
        await recordTo(44);
        expect(s.guard.showActivityDialog.value).toBe(false);
        await recordTo(45);
        expect(s.guard.showActivityDialog.value).toBe(true);
        s.guard.handleExtend(30);
        expect(s.guard.showActivityDialog.value).toBe(false);
        await recordTo(74);
        expect(s.guard.showActivityDialog.value).toBe(false);
        await recordTo(75);
        expect(s.guard.showActivityDialog.value).toBe(true);
    });

    it('ends the recording when nobody answers for 10 minutes', async () => {
        await recordTo(45);
        vi.advanceTimersByTime(9 * MINUTE);
        expect(s.onEndSession).not.toHaveBeenCalled();
        vi.advanceTimersByTime(MINUTE);
        expect(s.onEndSession).toHaveBeenCalledTimes(1);
    });

    it('does not end a recording that was extended', async () => {
        await recordTo(45);
        s.guard.handleExtend(30);
        vi.advanceTimersByTime(20 * MINUTE);
        expect(s.onEndSession).not.toHaveBeenCalled();
    });
});

describe('spoken alerts', () => {
    const hush = async (silent = true) => {
        s.isSilent.value = silent;
        await nextTick();
    };

    it('warns, chimes at 15 seconds and warns again at 30', async () => {
        await hush();
        expect(s.guard.showSilenceDialog.value).toBe(true);
        expect(played).toEqual(['no-audio.mp3']);
        vi.advanceTimersByTime(15000);
        expect(played).toEqual(['no-audio.mp3']);
        vi.advanceTimersByTime(15000);
        expect(played).toEqual(['no-audio.mp3', 'no-audio.mp3']);
    });

    it('does not count its own voice as sound', async () => {
        await hush();
        expect(s.alertPlaying.value).toBe(true);
        vi.advanceTimersByTime(5900); // a 5 second clip and a second of echo
        expect(s.alertPlaying.value).toBe(true);
        vi.advanceTimersByTime(200);
        expect(s.alertPlaying.value).toBe(false);
    });

    it('says so when it hears sound again', async () => {
        await hush();
        await hush(false);
        expect(s.guard.showSilenceDialog.value).toBe(false);
        expect(played).toEqual(['no-audio.mp3', 'heard-again.mp3']);
    });

    it('stays quiet about it when the person dismissed the warning', async () => {
        await hush();
        s.guard.handleSilenceDismiss();
        await hush(false);
        expect(played).toEqual(['no-audio.mp3']);
    });

    it('pauses after two silent minutes and says why', async () => {
        await hush();
        vi.advanceTimersByTime(2 * MINUTE);
        expect(s.onPauseSession).toHaveBeenCalled();
        expect(s.guard.showSilencePausedDialog.value).toBe(true);
        expect(played.at(-1)).toBe('auto-paused.mp3');
    });

    it('asks about a check-in and a long pause', async () => {
        await recordTo(45);
        expect(played).toEqual(['session-check.mp3']);
        s.guard.handleExtend(30);
        s.isPaused.value = true;
        await nextTick();
        vi.advanceTimersByTime(15 * MINUTE);
        expect(played.at(-1)).toBe('still-paused.mp3');
    });

    it('carries on with the warning when the browser blocks the voice', async () => {
        playRejects = true;
        await hush();
        await hush(false);
        expect(played).toEqual(['no-audio.mp3']);
    });
});

it('ends the session with the current sign-in when the tab closes', async () => {
    useUserStore().user = { auth: { idToken: 'fresh' } };
    await recordTo(1);
    window.dispatchEvent(new Event('pagehide'));
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/sessions\/session\/s1\/end$/), expect.objectContaining({
        method: 'PUT', keepalive: true, body: '{"audioDurationSeconds":60}',
        headers: expect.objectContaining({ Authorization: 'Bearer fresh' }),
    }));
});
