/**
 * Shared API client helper with safe JSON parsing, AbortController timeout,
 * Firebase Bearer token attachment, and clear separation between network and HTTP errors.
 */

let authTokenProvider = null;

export function setAuthTokenProvider(provider) {
  authTokenProvider = typeof provider === 'function' ? provider : null;
}

async function resolveAuthHeaders(headers = {}, forceRefresh = false) {
  if (headers.Authorization || headers.authorization || !authTokenProvider) {
    return {};
  }
  try {
    const token = await authTokenProvider(forceRefresh);
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export class ApiRequestError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', isNetworkError = false } = {}) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.isNetworkError = isNetworkError;
  }
}

export async function safeFetchJson(
  url,
  { method = 'GET', body, headers = {}, timeoutMs = 65000, signal: externalSignal } = {},
) {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new DOMException('Request aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const executeFetch = async (forceRefreshToken = false) => {
      const authHeaders = await resolveAuthHeaders(headers, forceRefreshToken);
      const fetchOpts = {
        method,
        headers: {
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...authHeaders,
          ...headers,
        },
        signal: controller.signal,
      };
      if (body !== undefined) {
        fetchOpts.body = typeof body === 'string' ? body : JSON.stringify(body);
      }
      return fetch(url, fetchOpts);
    };

    let res = await executeFetch(false);
    if (res.status === 401 && authTokenProvider && !headers.Authorization && !headers.authorization) {
      const refreshed = await resolveAuthHeaders(headers, true);
      if (refreshed.Authorization) {
        res = await executeFetch(true);
      }
    }

    const rawText = await res.text();
    let parsed = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const serverMsg = parsed?.error || parsed?.message;
      const fallbackMsg =
        res.status >= 500
          ? `Backend server returned status ${res.status}. Please retry in a moment.`
          : `Request failed with status ${res.status}.`;
      throw new ApiRequestError(serverMsg || fallbackMsg, {
        status: res.status,
        code: parsed?.code || `HTTP_${res.status}`,
      });
    }

    if (parsed === null) {
      throw new ApiRequestError(
        'Unexpected non-JSON response from server. Make sure the ArtMind Express server is running.',
        { status: res.status, code: 'INVALID_SERVER_RESPONSE' },
      );
    }

    return parsed;
  } catch (err) {
    if (err instanceof ApiRequestError) throw err;
    if (err?.name === 'AbortError') {
      if (timedOut) {
        throw new ApiRequestError('The request timed out before the server responded. Please retry.', {
          status: 504,
          code: 'CLIENT_TIMEOUT',
          isNetworkError: true,
        });
      }
      throw err;
    }

    throw new ApiRequestError(
      'Unable to reach the ArtMind backend server. Check that the server is running and you are connected.',
      {
        status: 0,
        code: 'NETWORK_UNREACHABLE',
        isNetworkError: true,
      },
    );
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function streamPostSse(
  url,
  { body, headers = {}, timeoutMs = 65000, signal: externalSignal, onEvent } = {},
) {
  const controller = new AbortController();
  let timedOut = false;

  let timer = null;
  const resetTimer = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  };
  resetTimer();

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new DOMException('Request aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const openStream = async (forceRefreshToken = false) => {
      const authHeaders = await resolveAuthHeaders(headers, forceRefreshToken);
      return fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          ...authHeaders,
          ...headers,
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
        signal: controller.signal,
      });
    };

    let res = await openStream(false);
    if (res.status === 401 && authTokenProvider && !headers.Authorization && !headers.authorization) {
      const refreshed = await resolveAuthHeaders(headers, true);
      if (refreshed.Authorization) {
        res = await openStream(true);
      }
    }

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('text/event-stream')) {
      const raw = await res.text();
      let parsed = null;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        parsed = null;
      }
      throw new ApiRequestError(
        parsed?.error || parsed?.message || `Request failed with status ${res.status}.`,
        { status: res.status, code: parsed?.code || `HTTP_${res.status}` },
      );
    }

    if (!res.body) {
      throw new ApiRequestError('Streaming response body unavailable.', {
        status: res.status,
        code: 'STREAM_UNAVAILABLE',
      });
    }

    const reader = res.body.getReader();
    const decoder = new globalThis.TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      resetTimer();
      buffer += decoder.decode(value, { stream: true });

      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) !== -1) {
        const rawBlock = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const lines = rawBlock.split('\n');
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          let evt = null;
          try {
            evt = JSON.parse(jsonStr);
          } catch {
            continue;
          }
          if (evt) onEvent?.(evt);
        }
      }
    }
  } catch (err) {
    if (err instanceof ApiRequestError) throw err;
    if (err?.name === 'AbortError') {
      if (timedOut) {
        throw new ApiRequestError('The request timed out before the server responded. Please retry.', {
          status: 504,
          code: 'CLIENT_TIMEOUT',
          isNetworkError: true,
        });
      }
      throw err;
    }
    throw new ApiRequestError(
      'Unable to reach the ArtMind backend server. Check that the server is running and you are connected.',
      {
        status: 0,
        code: 'NETWORK_UNREACHABLE',
        isNetworkError: true,
      },
    );
  } finally {
    if (timer) clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
