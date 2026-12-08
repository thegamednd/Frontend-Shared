import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { fetchAuthSession } = vi.hoisted(() => ({ fetchAuthSession: vi.fn() }));
vi.mock('aws-amplify/auth', () => ({ fetchAuthSession }));

const session = (token) => ({ tokens: token ? { idToken: { toString: () => token } } : {} });

let sockets;
class FakeSocket {
    constructor(url) { this.url = url; this.send = vi.fn(); this.close = vi.fn(); sockets.push(this); }
}

async function setup() {
    vi.resetModules();
    vi.stubEnv('VITE_WEBSOCKET_URL', 'wss://example.test');
    const { useAIStream } = await import('./useAIStream');
    const stream = useAIStream();
    await stream.connect();
    const emit = (msg) => sockets[0].onmessage({ data: JSON.stringify(msg) });
    return { stream, emit };
}

beforeEach(() => {
    sockets = [];
    vi.stubGlobal('WebSocket', FakeSocket);
    fetchAuthSession.mockReset();
    fetchAuthSession.mockResolvedValue(session('id-token-1'));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('useAIStream gossip', () => {
    it('ai_gossip calls onGossip with text and conversationId', async () => {
        const { stream, emit } = await setup();
        const fn = vi.fn();
        stream.onGossip(fn);
        emit({ type: 'ai_gossip', conversationId: 'c1', text: 'They say the Vanes are feuding.' });
        expect(fn).toHaveBeenCalledWith({ text: 'They say the Vanes are feuding.', conversationId: 'c1' });
    });

    it('does not touch isStreaming and does nothing without a callback', async () => {
        const { stream, emit } = await setup();
        stream.startStreaming();
        expect(() => emit({ type: 'ai_gossip', conversationId: 'c1', text: 'x' })).not.toThrow();
        expect(stream.isStreaming.value).toBe(true);
    });
});

describe('useAIStream connect auth', () => {
    async function load() {
        vi.resetModules();
        vi.stubEnv('VITE_WEBSOCKET_URL', 'wss://example.test');
        const { useAIStream } = await import('./useAIStream');
        return useAIStream();
    }

    it('connects with the ID token as a url-encoded query param', async () => {
        fetchAuthSession.mockResolvedValue(session('a.b+c/='));
        const stream = await load();
        await stream.connect();
        expect(sockets).toHaveLength(1);
        expect(sockets[0].url).toBe('wss://example.test?token=a.b%2Bc%2F%3D');
    });

    it('does not connect without a token', async () => {
        fetchAuthSession.mockResolvedValue(session(null));
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const stream = await load();
        await stream.connect();
        expect(sockets).toHaveLength(0);
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });

    it('does not connect when fetching the session throws', async () => {
        fetchAuthSession.mockRejectedValue(new Error('no session'));
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const stream = await load();
        await stream.connect();
        expect(sockets).toHaveLength(0);
    });

    it('fetches a fresh token on reconnect', async () => {
        vi.useFakeTimers();
        try {
            fetchAuthSession.mockResolvedValueOnce(session('first'));
            const stream = await load();
            await stream.connect();
            fetchAuthSession.mockResolvedValue(session('second'));
            await sockets[0].onclose({ code: 1006 });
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
        const stream = await load();
        const pending = stream.connect();
        stream.disconnect();
        resolve(session('late'));
        await pending;
        expect(sockets).toHaveLength(0);
    });
});
