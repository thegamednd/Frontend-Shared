import { ref } from 'vue';
import { fetchAuthSession } from 'aws-amplify/auth';

const WEBSOCKET_URL = import.meta.env.VITE_WEBSOCKET_URL;

export function useAIStream() {
  const connectionId = ref(null);
  const isConnected = ref(false);
  const isStreaming = ref(false);

  let socket = null;
  let reconnectAttempts = 0;
  const maxReconnectAttempts = 5;
  const reconnectDelay = 3000;
  let reconnectTimer = null;
  let intentionalClose = false;

  // Callback registrations
  let tokenCallback = null;
  let toolUseCallback = null;
  let completeCallback = null;
  let errorCallback = null;
  let needMoreCreditsCallback = null;
  let deepProgressCallback = null;
  let gossipCallback = null;

  function onToken(fn) { tokenCallback = fn; }
  function onToolUse(fn) { toolUseCallback = fn; }
  function onComplete(fn) { completeCallback = fn; }
  function onError(fn) { errorCallback = fn; }
  function onNeedMoreCredits(fn) { needMoreCreditsCallback = fn; }
  function onDeepProgress(fn) { deepProgressCallback = fn; }
  function onGossip(fn) { gossipCallback = fn; }

  async function getAuthToken() {
    try {
      const session = await fetchAuthSession();
      return session.tokens?.idToken?.toString();
    } catch {
      return null;
    }
  }

  async function connect() {
    if (!WEBSOCKET_URL) {
      console.warn('WebSocket URL not configured');
      return;
    }

    intentionalClose = false;

    // The $connect authorizer verifies this ID token. Fetch a fresh one on every
    // connect and reconnect so an expired token is never reused.
    const token = await getAuthToken();
    if (intentionalClose) {
      // disconnect() happened while the token was loading.
      return;
    }
    if (!token) {
      console.warn('AI stream: not signed in, skipping connect');
      return;
    }

    try {
      socket = new WebSocket(`${WEBSOCKET_URL}?token=${encodeURIComponent(token)}`);

      socket.onopen = () => {
        isConnected.value = true;
        reconnectAttempts = 0;

        // Subscribe for AI streaming
        socket.send(JSON.stringify({ action: 'ai_subscribe' }));
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          switch (message.type) {
            case 'ai_subscribed':
              connectionId.value = message.connectionId;
              break;

            case 'ai_token':
              if (!isStreaming.value) break;
              if (tokenCallback) tokenCallback(message.text);
              break;

            case 'ai_tool_use':
              // Forward toolName plus full message details so consumers can
              // react to specific tools (e.g. propose_rule_change carries a
              // proposalId for deep-linking into the review drawer).
              if (toolUseCallback) toolUseCallback(message.toolName, message);
              break;

            case 'ai_complete':
              isStreaming.value = false;
              if (completeCallback) completeCallback(message);
              break;

            case 'ai_error':
              isStreaming.value = false;
              if (errorCallback) errorCallback(message.errorMessage || 'An error occurred');
              break;

            case 'ai_need_more_credits':
              if (needMoreCreditsCallback) needMoreCreditsCallback(message);
              break;

            case 'ai_deep_progress':
              if (deepProgressCallback) deepProgressCallback(message);
              break;

            case 'ai_gossip':
              // Arrives after ai_complete, so it never changes isStreaming.
              if (gossipCallback) gossipCallback({ text: message.text, conversationId: message.conversationId });
              break;
          }
        } catch (err) {
          console.error('AI stream message parse error:', err);
        }
      };

      socket.onclose = async (event) => {
        isConnected.value = false;
        connectionId.value = null;

        if (!intentionalClose && event.code !== 1000) {
          await getAuthToken();
          attemptReconnect();
        }
      };

      socket.onerror = () => {
        isConnected.value = false;
      };
    } catch (err) {
      console.error('AI stream connection failed:', err);
      attemptReconnect();
    }
  }

  function attemptReconnect() {
    if (reconnectAttempts >= maxReconnectAttempts) {
      console.log('AI stream: max reconnect attempts reached');
      return;
    }

    reconnectAttempts++;
    reconnectTimer = setTimeout(() => connect(), reconnectDelay);
  }

  function disconnect() {
    intentionalClose = true;

    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    if (socket) {
      socket.close(1000, 'Component unmounted');
      socket = null;
    }

    isConnected.value = false;
    isStreaming.value = false;
    connectionId.value = null;
  }

  function startStreaming() {
    isStreaming.value = true;
  }

  function stopStreaming() {
    isStreaming.value = false;
  }

  return {
    connectionId,
    isConnected,
    isStreaming,
    connect,
    disconnect,
    onToken,
    onToolUse,
    onComplete,
    onError,
    onNeedMoreCredits,
    onDeepProgress,
    onGossip,
    startStreaming,
    stopStreaming,
  };
}
