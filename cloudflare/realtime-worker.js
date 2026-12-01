const sfuOrigin = 'https://rtc.live.cloudflare.com';
const sessionOperations = {
  'POST tracks': 'tracks/new',
  'PUT renegotiate': 'renegotiate',
  'PUT close': 'tracks/close',
};

function reply(data, status) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Internal Worker. The caller must enforce room membership, session ownership,
// publish permissions and same-room track subscriptions before forwarding.
export default {
  async fetch(request, env) {
    const pathname = new URL(request.url).pathname;
    const creating = pathname === '/sessions' && request.method === 'POST';
    const match = pathname.match(/^\/sessions\/([A-Za-z0-9_-]{1,128})\/(tracks|renegotiate|close)$/);
    const operation = match && sessionOperations[request.method + ' ' + match[2]];
    if (!creating && !operation) return new Response(null, { status: 404 });
    if (!env.SFU_APP_ID || !env.SFU_APP_SECRET) {
      return reply({ error: 'voice-not-configured' }, 503);
    }

    let body;
    if (operation) {
      try {
        body = await request.text();
        if (new TextEncoder().encode(body).length > 65536) {
          return reply({ error: 'voice-request-too-large' }, 413);
        }
        const data = JSON.parse(body);
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          return reply({ error: 'voice-invalid-request' }, 400);
        }
      } catch {
        return reply({ error: 'voice-invalid-request' }, 400);
      }
    }

    try {
      const route = creating ? 'new' : match[1] + '/' + operation;
      const response = await fetch(
        `${sfuOrigin}/v1/apps/${encodeURIComponent(env.SFU_APP_ID)}/sessions/${route}`,
        {
          method: request.method,
          headers: {
            Authorization: `Bearer ${env.SFU_APP_SECRET}`,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          body,
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!response.ok) return reply({ error: 'voice-provider-unavailable' }, 502);
      if (response.status === 204 && operation) return new Response(null, { status: 204 });
      const data = await response.json();
      if (!creating) return reply(data, response.status);
      if (typeof data.sessionId !== 'string' || !data.sessionId) {
        return reply({ error: 'voice-provider-unavailable' }, 502);
      }
      return reply({ sessionId: data.sessionId }, 201);
    } catch {
      return reply({ error: 'voice-provider-unavailable' }, 502);
    }
  },
};
