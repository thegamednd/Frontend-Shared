import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, nextTick, ref } from 'vue';
import { createPinia } from 'pinia';

// One fake recorder per tab, in the order the tabs were opened
const recorders = vi.hoisted(() => []);
vi.mock('@shared/composables/useAudioRecorder', () => ({
    useAudioRecorder: () => {
        const recorder = {
            isRecording: ref(false),
            isPaused: ref(false),
            isSilent: ref(false),
            audioLevel: ref(0),
            duration: ref(0),
            error: ref(null),
            onChunkReady: vi.fn((cb) => (recorder.chunk = cb)),
            startRecording: vi.fn(async () => {
                recorder.isRecording.value = true;
            }),
            stopRecording: vi.fn(async () => {
                recorder.isRecording.value = false;
            }),
            pauseRecording: vi.fn(() => (recorder.isPaused.value = true)),
            resumeRecording: vi.fn(() => (recorder.isPaused.value = false)),
            switchMicrophone: vi.fn(),
            resetSilenceDetection: vi.fn(),
            flush: vi.fn(),
        };
        recorders.push(recorder);
        return recorder;
    },
}));
vi.mock('@shared/utils/api', () => ({
    default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
vi.mock('axios', () => ({ default: { put: vi.fn(), create: vi.fn() } }));
vi.mock('@shared/services/patreonService', () => ({}));
vi.mock('@shared/utils/audioSplitter', () => ({ splitAudioIfNeeded: vi.fn() }));

import axios from 'axios';
import apiClient from '@shared/utils/api';
import { useRecordingStore } from '@shared/stores/recording';
import { useScribeStore } from '@shared/stores/scribe';

const flush = async () => {
    for (let i = 0; i < 20; i++) {
        await nextTick();
        await Promise.resolve();
    }
};

let channels;
class FakeChannel {
    constructor() {
        channels.push(this);
    }
    postMessage(data) {
        const copy = structuredClone(data);
        for (const other of channels) {
            if (other !== this)
                Promise.resolve().then(() => other.onmessage?.({ data: copy }));
        }
    }
    close() {}
}

// Enough of the Web Locks API for one lock
function fakeLocks() {
    let held = 0;
    const waiting = [];
    const run = async (callback) => {
        held++;
        try {
            return await callback({});
        } finally {
            held--;
            if (!held) waiting.splice(0).forEach((go) => go());
        }
    };
    return {
        request: async (name, options, callback) => {
            if (held && options.ifAvailable) return callback(null);
            if (held) await new Promise((go) => waiting.push(go));
            return run(callback);
        },
    };
}

let apps;
function openTab() {
    const app = createApp({ render: () => null });
    const pinia = createPinia();
    app.use(pinia);
    const tab = {
        recording: useRecordingStore(pinia),
        sessions: useScribeStore(pinia),
        recorder: recorders[recorders.length - 1],
        pinia,
    };
    apps.push(tab);
    return tab;
}
const start = (tab, over = {}) =>
    tab.recording.start({ deviceId: 'm1', checkMinutes: 120, ...over });

beforeEach(() => {
    recorders.length = 0;
    channels = [];
    apps = [];
    vi.clearAllMocks();
    window.focus = () => {};
    vi.stubGlobal('BroadcastChannel', FakeChannel);
    Object.defineProperty(navigator, 'locks', {
        value: fakeLocks(),
        configurable: true,
    });
    vi.stubGlobal(
        'Audio',
        class {
            play = async () => {};
            pause() {}
        }
    );
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({}))
    );
    apiClient.post.mockImplementation(async (path) =>
        path.endsWith('/upload-url')
            ? { data: { uploadUrl: 'https://s3/put' } }
            : { data: { sessionId: 's1', status: 'recording' } }
    );
    apiClient.put.mockResolvedValue({ data: {} });
    apiClient.get.mockResolvedValue({
        data: { sessionId: 's1', status: 'uploaded', audioDurationSeconds: 60 },
    });
    axios.put.mockResolvedValue({});
});
afterEach(() => {
    apps.forEach((tab) => tab.recording.$dispose());
    vi.unstubAllGlobals();
    delete navigator.locks;
});

describe('recording store', () => {
    it('keeps going after the component that started it is gone', async () => {
        const pinia = createPinia();
        let recording;
        const page = createApp({
            setup() {
                recording = useRecordingStore();
                return () => null;
            },
        });
        page.use(pinia);
        page.mount(document.createElement('div'));
        await recording.start({ deviceId: 'm1', checkMinutes: 120 });
        page.unmount();
        await flush();
        recorders[0].duration.value = 75;
        await flush();
        expect(recorders[0].stopRecording).not.toHaveBeenCalled();
        expect(recording.view).toMatchObject({
            sessionId: 's1',
            duration: 75,
            isPaused: false,
        });
        recording.$dispose();
    });

    it('uploads to its own session whatever else is open on the Scribe page', async () => {
        const tab = openTab();
        await start(tab);
        tab.sessions.currentSession = { sessionId: 'other', status: 'review' };
        tab.recorder.chunk(new Blob(['a']), 0);
        await flush();
        expect(apiClient.post).toHaveBeenLastCalledWith(
            expect.stringMatching(/\/sessions\/session\/s1\/upload-url$/),
            expect.objectContaining({ chunkIndex: 0 })
        );
        expect(tab.recording.view.chunksUploaded).toBe(1);

        tab.recorder.duration.value = 60;
        await tab.recording.end();
        expect(apiClient.put).toHaveBeenCalledWith(expect.stringMatching(/\/sessions\/session\/s1\/end$/), {
            audioDurationSeconds: 60,
        });
        expect(tab.sessions.currentSession).toEqual({
            sessionId: 'other',
            status: 'review',
        });
        expect(tab.recording.view).toBe(null);
    });

    it('waits for every upload before ending the session', async () => {
        const tab = openTab();
        await start(tab);
        const finish = [];
        axios.put.mockImplementation(
            () => new Promise((resolve) => finish.push(resolve))
        );
        tab.recorder.chunk(new Blob(['a']), 0);
        tab.recorder.chunk(new Blob(['b']), 1);
        await flush();
        const ended = tab.recording.end();
        await flush();
        expect(tab.recording.view.isEnding).toBe(true);
        finish[1]();
        await flush();
        expect(apiClient.put).not.toHaveBeenCalled();
        finish[0]();
        await ended;
        expect(apiClient.put).toHaveBeenCalledTimes(1);
    });

    it('ends only once when asked twice', async () => {
        const tab = openTab();
        await start(tab);
        await Promise.all([tab.recording.end(), tab.recording.end()]);
        expect(apiClient.put).toHaveBeenCalledTimes(1);
    });

    it('leaves the recording alone when start is pressed again', async () => {
        const tab = openTab();
        const first = start(tab);
        await expect(start(tab)).rejects.toThrow('already being recorded');
        await first;
        await expect(start(tab)).rejects.toThrow('already being recorded');
        expect(tab.recording.view.sessionId).toBe('s1');
        expect(apiClient.post).toHaveBeenCalledTimes(1);
        await tab.recording.end();
        await start(tab);
        expect(tab.recording.view.sessionId).toBe('s1');
    });

    it('lets go of the recording even when the session cannot be ended', async () => {
        const tab = openTab();
        await start(tab);
        apiClient.put.mockRejectedValue(new Error('offline'));
        await expect(tab.recording.end()).rejects.toThrow('offline');
        expect(tab.recording.view).toBe(null);
        apiClient.put.mockResolvedValue({ data: {} });
        await start(tab);
        expect(tab.recording.view).not.toBe(null);
    });

    it('forgets the recording when the microphone will not open', async () => {
        const tab = openTab();
        tab.recorder.startRecording.mockRejectedValueOnce(new Error('denied'));
        await expect(start(tab)).rejects.toThrow('denied');
        expect(tab.recording.view).toBe(null);
        await start(tab);
        expect(tab.recording.view).not.toBe(null);
    });

    it('asks before the tab is closed or reloaded, and saves what it has so far', async () => {
        const tab = openTab();
        const leave = () => {
            const event = new Event('beforeunload', { cancelable: true });
            window.dispatchEvent(event);
            return event.defaultPrevented;
        };
        expect(leave()).toBe(false);
        await start(tab);
        expect(leave()).toBe(true);
        expect(tab.recorder.flush).toHaveBeenCalledTimes(1);
        await tab.recording.end();
        expect(leave()).toBe(false);
    });

    it('stops without the server when the person is already signed out', async () => {
        const tab = openTab();
        await start(tab);
        await tab.recording.abandon();
        expect(tab.recorder.stopRecording).toHaveBeenCalled();
        expect(apiClient.put).not.toHaveBeenCalled();
        expect(tab.recording.view).toBe(null);
    });
});

describe('recording with other tabs open', () => {
    it('shows the recording in the other tabs', async () => {
        const [a, b] = [openTab(), openTab()];
        await start(a);
        a.recorder.duration.value = 3723;
        await flush();
        expect(a.recording.isHere).toBe(true);
        expect(b.recording.isHere).toBe(false);
        expect(b.recording.view).toMatchObject({
            sessionId: 's1',
            duration: 3723,
        });
        await a.recording.end();
        await flush();
        expect(b.recording.view).toBe(null);
    });

    it('shows it in a tab opened after the recording began', async () => {
        const a = openTab();
        await start(a);
        const b = openTab();
        await flush();
        expect(b.recording.view?.sessionId).toBe('s1');
    });

    it('will not start a second recording', async () => {
        const [a, b] = [openTab(), openTab()];
        await start(a);
        // Even in the moment before the other tab has heard about it
        await expect(start(b)).rejects.toThrow('already being recorded');
        expect(apiClient.post).toHaveBeenCalledTimes(1);
    });

    it('pauses, resumes and ends from another tab', async () => {
        const [a, b] = [openTab(), openTab()];
        await start(a);
        await flush();
        b.recording.pause();
        await flush();
        expect(a.recorder.pauseRecording).toHaveBeenCalled();
        expect(b.recording.view.isPaused).toBe(true);
        b.recording.resume();
        await flush();
        expect(b.recording.view.isPaused).toBe(false);
        await b.recording.end();
        expect(apiClient.put).toHaveBeenCalledTimes(1);
        expect(b.recording.view).toBe(null);
        expect(b.recorder.stopRecording).not.toHaveBeenCalled();
    });

    it('asks the check-in question everywhere and takes the answer from any tab', async () => {
        const [a, b] = [openTab(), openTab()];
        await start(a);
        a.recorder.duration.value = 2 * 3600;
        await flush();
        expect(a.recording.view.dialog).toBe('activity');
        expect(b.recording.view.dialog).toBe('activity');
        b.recording.extend(60);
        await flush();
        expect(a.recording.view.dialog).toBe(null);
        expect(b.recording.view.dialog).toBe(null);
        a.recorder.duration.value = 3 * 3600;
        await flush();
        expect(b.recording.view.dialog).toBe('activity');
    });

    it('drops the bar when the recording tab is gone without a word', async () => {
        const [a, b] = [openTab(), openTab()];
        await start(a);
        await flush();
        channels[0].postMessage = () => {}; // crashed: says nothing
        a.recording.$dispose(); // the browser frees its lock
        await flush();
        expect(b.recording.view).toBe(null);
    });
});
