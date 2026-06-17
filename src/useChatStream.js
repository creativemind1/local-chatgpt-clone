import { useState, useRef, useCallback } from 'react';

const API_BASE = 'http://localhost:3001';

/**
 * Encapsulates: sending a message, opening a streamed response,
 * and updating the in-progress assistant message token by token.
 *
 * Key idea: we do NOT push a new array element per token. We mutate
 * the last message's content via functional setState, so React only
 * re-renders the changed message, not the whole list from scratch.
 */
export function useChatStream(conversationId, onMessagesChange) {
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef(null);

  const sendMessage = useCallback(async (text, currentMessages, setMessages) => {
    if (!conversationId || !text.trim()) return;

    // Optimistically add the user message + an empty assistant placeholder.
    const userMsg = { role: 'user', content: text };
    const assistantMsg = { role: 'assistant', content: '' };
    setMessages([...currentMessages, userMsg, assistantMsg]);

    setIsStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch(
        `${API_BASE}/api/chat/${conversationId}/stream`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text }),
          signal: controller.signal,
        }
      );

      if (!response.ok || !response.body) {
        throw new Error(`Server responded with ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Our server writes SSE-style "data: {...}\n\n" blocks.
        // Split on the double-newline that separates events.
        const events = buffer.split('\n\n');
        buffer = events.pop(); // hold incomplete trailing event

        for (const evt of events) {
          if (!evt.startsWith('data: ')) continue;
          const payload = JSON.parse(evt.slice(6));

          if (payload.token) {
            // Append this token to the LAST message only.
            setMessages((prev) => {
              const updated = [...prev];
              const lastIdx = updated.length - 1;
              updated[lastIdx] = {
                ...updated[lastIdx],
                content: updated[lastIdx].content + payload.token,
              };
              return updated;
            });
          }

          if (payload.error) {
            console.error('Stream error from server:', payload.error);
          }
          // payload.done just signals completion - nothing to do,
          // the loop will exit on reader's done flag.
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error('Failed to stream message:', err);
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  }, [conversationId]);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return { sendMessage, isStreaming, stopStreaming };
}
