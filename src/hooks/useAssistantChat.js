import { useCallback, useEffect, useRef, useState } from 'react';
import { streamPostSse } from '../services/apiClient.js';

export function useAssistantChat({ artworks, favorites = [], history = [], activeArtwork = null }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedPrompt, setLastFailedPrompt] = useState('');
  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');
  const inFlightRef = useRef(false);
  const abortRef = useRef(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const sendMessage = useCallback(
    async (promptText, { appendUserMessage = true } = {}) => {
      const trimmed = String(promptText || '').trim();
      if (!trimmed || inFlightRef.current) return false;

      inFlightRef.current = true;
      setError('');
      setLastFailedPrompt('');

      const controller = new AbortController();
      abortRef.current = controller;

      const nextHistory = appendUserMessage
        ? [...messages, { id: `u-${Date.now()}`, role: 'user', text: trimmed, referencedArtworks: [] }]
        : [...messages];

      if (appendUserMessage) {
        setMessages(nextHistory);
      }
      setLoading(true);

      // Build grounded artwork context: pinned works > open artwork > collector favorites/history
      const contextSet = new Set([compareA, compareB, activeArtwork?.id].filter(Boolean));
      if (contextSet.size === 0) {
        for (const fav of favorites.slice(0, 2)) {
          const id = fav.artworkId || fav.id;
          if (id) contextSet.add(id);
        }
        for (const item of history.slice(0, 2)) {
          const id = item.artworkId || item.id;
          if (id && contextSet.size < 3) contextSet.add(id);
        }
      }

      const assistantMsgId = `a-${Date.now()}`;
      let streamedText = '';
      let streamError = '';

      try {
        await streamPostSse('/api/ai/assistant/stream', {
          timeoutMs: 65000,
          signal: controller.signal,
          body: {
            message: trimmed,
            history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
            contextArtworkIds: Array.from(contextSet).slice(0, 3),
          },
          onEvent: (evt) => {
            if (controller.signal.aborted) return;
            if (evt.type === 'delta' && evt.text) {
              streamedText += evt.text;
              const snapshotText = streamedText;
              setMessages((prev) => {
                const idx = prev.findIndex((m) => m.id === assistantMsgId);
                if (idx === -1) {
                  return [
                    ...prev,
                    {
                      id: assistantMsgId,
                      role: 'assistant',
                      text: snapshotText,
                      model: '',
                      referencedArtworks: [],
                    },
                  ];
                }
                const updated = prev.slice();
                updated[idx] = { ...updated[idx], text: snapshotText };
                return updated;
              });
            } else if (evt.type === 'done') {
              setMessages((prev) => {
                const idx = prev.findIndex((m) => m.id === assistantMsgId);
                if (idx === -1) {
                  return [
                    ...prev,
                    {
                      id: assistantMsgId,
                      role: 'assistant',
                      text: streamedText || 'I could not generate a response for that question.',
                      model: evt.model || '',
                      referencedArtworks: evt.referencedArtworks || [],
                    },
                  ];
                }
                const updated = prev.slice();
                updated[idx] = {
                  ...updated[idx],
                  model: evt.model || '',
                  referencedArtworks: evt.referencedArtworks || [],
                };
                return updated;
              });
            } else if (evt.type === 'error') {
              streamError = evt.error || 'Unable to reach AI Art Assistant.';
            }
          },
        });

        if (streamError) {
          throw new Error(streamError);
        }
        return true;
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted) {
          return false;
        }
        if (!streamedText) {
          setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
        }
        setError(err?.message || 'Unable to reach AI Art Assistant.');
        setLastFailedPrompt(trimmed);
        return false;
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        inFlightRef.current = false;
        setLoading(false);
      }
    },
    [messages, compareA, compareB, activeArtwork?.id, favorites, history],
  );

  const retryLast = useCallback(() => {
    if (!lastFailedPrompt || inFlightRef.current) return;
    sendMessage(lastFailedPrompt, { appendUserMessage: false });
  }, [lastFailedPrompt, sendMessage]);

  const resetChat = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    setLoading(false);
    setMessages([]);
    setError('');
    setLastFailedPrompt('');
  }, []);

  const pinPrimaryArtwork = useCallback(
    (artworkId) => {
      if (!artworkId) {
        setCompareA('');
        return;
      }
      if (artworks.some((a) => a.id === artworkId)) {
        setCompareA(artworkId);
      }
    },
    [artworks],
  );

  return {
    messages,
    loading,
    error,
    lastFailedPrompt,
    compareA,
    compareB,
    setCompareA,
    setCompareB,
    pinPrimaryArtwork,
    sendMessage,
    retryLast,
    resetChat,
  };
}
