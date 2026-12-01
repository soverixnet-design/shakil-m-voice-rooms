const sfuOrigin = 'https://rtc.live.cloudflare.com';

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/sessions' || request.method !== 'POST') {
      return new Response(null, { status: 404 });
    }

    const reply = (data, status) => Response.json(data, {
      status,
      headers: { 'Cache-Control': 'no-store' },
    });

    if (!env.SFU_APP_ID || !env.SFU_APP_SECRET) {
      return reply({ error: 'voice-not-configured' }, 503);
    }

    try {
      const response = await fetch(
        `${sfuOrigin}/v1/apps/${encodeURIComponent(env.SFU_APP_ID)}/sessions/new`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.SFU_APP_SECRET}` },
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!response.ok) return reply({ error: 'voice-provider-unavailable' }, 502);
      const { sessionId } = await response.json();
      if (typeof sessionId !== 'string' || !sessionId) {
        return reply({ error: 'voice-provider-unavailable' }, 502);
      }
      return reply({ sessionId }, 201);
    } catch {
      return reply({ error: 'voice-provider-unavailable' }, 502);
    }
  },
};
