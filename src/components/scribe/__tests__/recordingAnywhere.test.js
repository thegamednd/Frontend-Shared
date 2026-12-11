import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import { createPinia } from 'pinia';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';

const recorder = vi.hoisted(() => ({}));
vi.mock('@shared/composables/useAudioRecorder', () => ({ useAudioRecorder: () => recorder }));
vi.mock('@shared/utils/api', () => ({
    default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
vi.mock('@shared/components/cms/InlineEditor.vue', () => ({ default: { render: () => null } }));
vi.mock('@shared/components/ai/AIPurchaseCredits.vue', () => ({ default: { render: () => h('p', 'Pick a pack') } }));
vi.mock('vue-multiselect', () => ({ default: { render: () => null } }));
vi.mock('@shared/utils/audioSplitter', () => ({ splitAudioIfNeeded: vi.fn() }));
vi.mock('@shared/utils/audioDownloader', () => ({ downloadSessionAudio: vi.fn() }));

import apiClient from '@shared/utils/api';
import RecordingBar from '@shared/components/scribe/RecordingBar.vue';
import RecordingDialogs from '@shared/components/scribe/RecordingDialogs.vue';
import RealmScribe from '@shared/views/scribe/RealmScribe.vue';
import { useRecordingShell } from '@shared/composables/useRecordingShell';
import { useRecordingStore } from '@shared/stores/recording';
import { useScribeStore } from '@shared/stores/scribe';
import { useRealmStore } from '@shared/stores/realm';
import { useUserStore } from '@shared/stores/user';

const flush = async () => {
    for (let i = 0; i < 25; i++) {
        await nextTick();
        await Promise.resolve();
    }
};
const page = () => document.body.textContent.replace(/\s+/g, ' ');
const bar = () => document.querySelector('.recordingBar');
const dialog = () => document.querySelector('dialog[open]');
const button = (words, root = document) =>
    [...root.querySelectorAll('button')].find((b) => b.textContent.replace(/\s+/g, ' ').includes(words));
const click = async (words, root) => {
    button(words, root).click();
    await flush();
};

let app, router, recording, scribe, user;
let server; // sessions the API knows, by id
let balance;

beforeEach(async () => {
    document.body.innerHTML = '';
    localStorage.clear();
    vi.clearAllMocks();
    Object.assign(recorder, {
        isRecording: ref(false), isPaused: ref(false), isSilent: ref(false), audioLevel: ref(0),
        duration: ref(0), error: ref(null), onChunkReady: vi.fn(),
        startRecording: vi.fn(async () => { recorder.isRecording.value = true; }),
        stopRecording: vi.fn(async () => {
            recorder.isRecording.value = false;
            recorder.isPaused.value = false;
        }),
        pauseRecording: vi.fn(() => (recorder.isPaused.value = true)),
        resumeRecording: vi.fn(() => (recorder.isPaused.value = false)),
        switchMicrophone: vi.fn(async () => {}),
        resetSilenceDetection: vi.fn(),
        flush: vi.fn(),
    });
    vi.stubGlobal('BroadcastChannel', undefined);
    vi.stubGlobal('Audio', class { play = async () => {}; pause() {} });
    window.focus = () => {};
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function () {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
    };
    navigator.mediaDevices = {
        addEventListener: () => {}, removeEventListener: () => {},
        getUserMedia: async () => ({ getTracks: () => [] }),
        enumerateDevices: async () => [
            { kind: 'audioinput', deviceId: 'm1', label: 'Table mic' },
            { kind: 'audioinput', deviceId: 'm2', label: 'Headset' },
        ],
    };
    balance = 900;
    server = { s1: { sessionId: 's1', status: 'recording' } };
    apiClient.get.mockImplementation(async (path) => {
        if (path.endsWith('/sessions/wallet')) return { data: { balance } };
        const id = path.match(/session\/(\w+)$/)?.[1];
        return { data: id ? { ...server[id] } : [] };
    });
    apiClient.post.mockImplementation(async () => ({ data: { ...server.s1 } }));
    apiClient.put.mockImplementation(async () => {
        server.s1 = { sessionId: 's1', status: 'uploaded', audioDurationSeconds: 7200 };
        return { data: {} };
    });

    router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/realm/scribe', name: 'RealmScribe', component: RealmScribe },
            { path: '/library', component: { render: () => h('a', { href: '/rooms/inn' }, 'Books') } },
            { path: '/rooms/:id', component: { render: () => h('p', 'The inn') } },
        ],
    });
    router.push('/realm/scribe');
    await router.isReady();
    const el = document.createElement('div');
    document.body.appendChild(el);
    app = createApp({
        setup() {
            useRecordingShell();
            return () => [h(RecordingBar), h(RouterView), h(RecordingDialogs)];
        },
    });
    const pinia = createPinia();
    app.use(pinia);
    app.use(router);
    user = useUserStore(pinia);
    user.loaded = true;
    user.user = { username: 'u1', auth: {} };
    Object.defineProperty(useRealmStore(pinia), 'isOwner', { value: true });
    recording = useRecordingStore(pinia);
    scribe = useScribeStore(pinia);
    app.mount(el);
    await flush();
});
afterEach(() => {
    recording.$dispose();
    app.unmount();
    vi.unstubAllGlobals();
});

async function record() {
    await click('Start Session');
    await click('Start Recording', dialog());
}
const visit = async (path) => {
    await router.push(path);
    await flush();
};

describe('a recording while moving around the site', () => {
    it('has no bar until something is recording', async () => {
        expect(bar()).toBe(null);
        await record();
        expect(bar().textContent).toContain('Recording');
    });

    it('keeps recording on other pages, and the bar leads back to it', async () => {
        await record();
        await visit('/library');
        recorder.duration.value = 3723;
        await flush();
        expect(recorder.stopRecording).not.toHaveBeenCalled();
        expect(bar().textContent).toContain('01:02:03');

        bar().click();
        await flush();
        expect(router.currentRoute.value.name).toBe('RealmScribe');
        expect(document.querySelector('.recordingPanel').textContent).toContain('01:02:03');
        await click('End Session');
        expect(page()).toContain('Audio Uploaded');
        expect(page()).toContain('about 152 credits');
        expect(bar()).toBe(null);
    });

    it('is not ended by a plain link in an article', async () => {
        await record();
        await visit('/library');
        document.querySelector('a[href="/rooms/inn"]').click();
        await flush();
        expect(page()).toContain('The inn');
        expect(bar()).not.toBe(null);
    });

    it('asks the check-in question on any page, at the length chosen', async () => {
        await click('Start Session');
        const slider = dialog().querySelector('input[type=range]');
        slider.value = '60';
        slider.dispatchEvent(new Event('input'));
        await flush();
        await click('Start Recording', dialog());
        await visit('/library');
        recorder.duration.value = 3600;
        await flush();
        expect(dialog().textContent).toContain('Are you still');
        await click('Extend by 1h', dialog());
        expect(dialog()).toBe(null);

        recorder.duration.value = 2 * 3600;
        await flush();
        await click('End Session', dialog());
        expect(bar()).toBe(null);
        await visit('/realm/scribe');
        expect(page()).toContain('Audio Uploaded');
    });

    it('does not let Escape hide a question the recording is waiting on', async () => {
        await record();
        recorder.duration.value = 2 * 3600;
        await flush();
        dialog().close();
        await flush();
        expect(dialog()?.textContent).toContain('Are you still');
    });

    it('lets the microphone be switched from any page', async () => {
        await record();
        await visit('/library');
        recorder.isSilent.value = true;
        await flush();
        expect(dialog().textContent).toContain('No Audio Detected');
        dialog().querySelector('input[value="m2"]').click();
        await flush();
        await click('Switch Mic', dialog());
        expect(recorder.switchMicrophone).toHaveBeenCalledWith('m2');
        expect(dialog()).toBe(null);
    });

    it('still knows the microphones when the page is opened again', async () => {
        await record();
        await visit('/library');
        await visit('/realm/scribe');
        expect(document.querySelector('.currentMic').textContent).toContain('Table mic');
    });

    it('opens the recording even when another session was open', async () => {
        await record();
        await visit('/library');
        scribe.currentSession = { sessionId: 'old', status: 'failed' };
        bar().click();
        await flush();
        expect(document.querySelector('.recordingPanel')).not.toBe(null);
    });

    it('offers to end a recording that was cut off', async () => {
        scribe.currentSession = { sessionId: 's1', status: 'recording' };
        await flush();
        expect(page()).toContain('Recording stopped');
        await click('End Session');
        expect(page()).toContain('Audio Uploaded');
    });

    it('stops when the sign-in runs out', async () => {
        await record();
        user.user = null;
        await flush();
        expect(recorder.stopRecording).toHaveBeenCalled();
        expect(bar()).toBe(null);
    });
});

describe('credits', () => {
    const reload = async (amount) => {
        balance = amount;
        await scribe.getCredits();
        await flush();
    };

    it("shows the person's own credits and sells more", async () => {
        expect(page()).toContain('Your credits: 900');
        await click('Buy credits');
        expect(page()).toContain('Pick a pack');
    });

    it('needs 250 credits to record or upload', async () => {
        await reload(249);
        expect(button('Start Session').disabled).toBe(true);
        expect(button('Upload Recording').disabled).toBe(true);
        expect(page()).toContain('You need at least 250 credits');
        await reload(250);
        expect(button('Start Session').disabled).toBe(false);
    });

    it('blocks nothing while the balance is unknown', async () => {
        scribe.creditBalance = null;
        await flush();
        expect(button('Start Session').disabled).toBe(false);
    });

    it('says why a recording did not start', async () => {
        apiClient.post.mockRejectedValue({ response: { status: 402, data: { message: 'Too few credits.' } } });
        await record();
        expect(page()).toContain('Too few credits.');
        expect(bar()).toBe(null);
    });

    it('needs the estimate for a long recording, unless it is already paid for', async () => {
        await reload(250);
        scribe.currentSession = { sessionId: 's1', status: 'uploaded', audioDurationSeconds: 4 * 3600 };
        await flush();
        expect(page()).toContain('You need at least 285 credits');
        expect(button('Process Recording').disabled).toBe(true);
        scribe.currentSession.creditDeducted = true;
        await flush();
        expect(button('Process Recording').disabled).toBe(false);
    });
});
