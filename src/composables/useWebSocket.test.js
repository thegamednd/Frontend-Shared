import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { fetchAuthSession } = vi.hoisted(() => ({ fetchAuthSession: vi.fn() }));
vi.mock('aws-amplify/auth', () => ({ fetchAuthSession }));
vi.mock('aws-amplify/utils', () => ({ Hub: { listen: vi.fn(() => () => {}) } }));
vi.mock('vue', async (importOriginal) => ({ ...(await importOriginal()), onUnmounted: vi.fn() }));

const session = (token) => ({ tokens: token ? { idToken: { toString: () => token } } : {} });

let sockets;
class FakeSocket {
    constructor(url) { this.url = url; this.send = vi.fn(); this.close = vi.fn(); sockets.push(this); }
}

async function load() {
    vi.resetModules();
    vi.stubEnv('VITE_WEBSOCKET_URL', 'wss://example.test');
    const { useWebSocket } = await import('./useWebSocket');
    return useWebSocket();
}

beforeEach(() => {
    sockets = [];
    vi.stubGlobal('WebSocket', FakeSocket);
    fetchAuthSession.mockReset();
    fetchAuthSession.mockResolvedValue(session('id-token-1'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('useWebSocket connect auth', () => {
    it('connects with the ID token as a url-encoded query param and subscribes on open', async () => {
        fetchAuthSession.mockResolvedValue(session('a.b+c/='));
        const ws = await load();
        await ws.connect('tracker:realm-1', vi.fn());
        expect(sockets).toHaveLength(1);
        expect(sockets[0].url).toBe('wss://example.test?token=a.b%2Bc%2F%3D');
        sockets[0].onopen();
        expect(JSON.parse(sockets[0].send.mock.calls[0][0])).toEqual({ action: 'subscribe', characterId: 'tracker:realm-1' });
    });

    it('does not connect without a token', async () => {
        fetchAuthSession.mockResolvedValue(session(null));
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const ws = await load();
        await ws.connect('char-1', vi.fn());
        expect(sockets).toHaveLength(0);
        expect(warn).toHaveBeenCalled();
    });

    it('does not connect when fetching the session throws', async () => {
        fetchAuthSession.mockRejectedValue(new Error('no session'));
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const ws = await load();
        await ws.connect('char-1', vi.fn());
        expect(sockets).toHaveLength(0);
    });

    it('fetches a fresh token on reconnect', async () => {
        vi.useFakeTimers();
        try {
            fetchAuthSession.mockResolvedValueOnce(session('first'));
            const ws = await load();
            await ws.connect('char-1', vi.fn());
            fetchAuthSession.mockResolvedValue(session('second'));
            await sockets[0].onclose({ code: 1006, reason: '' });
            await vi.advanceTimersByTimeAsync(3000);
            expect(sockets).toHaveLength(2);
            expect(sockets[1].url).toBe('wss://example.test?token=second');
        } finally {
            vi.useRealTimers();
        }
    });

    it('does not open a socket if disconnect() runs while the token loads', async () => {
        let resolve;
        fetchAuthSession.mockReturnValue(new Promise((r) => { resolve = r; }));
        const ws = await load();
        const pending = ws.connect('char-1', vi.fn());
        ws.disconnect();
        resolve(session('late'));
        await pending;
        expect(sockets).toHaveLength(0);
    });

    it('forwards trackerUpdate messages to the handler', async () => {
        const ws = await load();
        const handler = vi.fn();
        await ws.connect('tracker:realm-1', handler);
        sockets[0].onmessage({ data: JSON.stringify({ type: 'trackerUpdate', realmId: 'realm-1', count: 3 }) });
        expect(handler).toHaveBeenCalledWith({ type: 'trackerUpdate', realmId: 'realm-1', count: 3 });
    });
});
