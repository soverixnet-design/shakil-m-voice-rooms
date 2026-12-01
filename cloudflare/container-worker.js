import { DurableObject } from 'cloudflare:workers';

const port = 10000;
const startupTimeoutMs = 30000;
const forwardedVariables = [
  'FIREBASE_SERVICE_ACCOUNT_JSON', 'SUPABASE_DATABASE_URL', 'ALLOWED_ORIGINS',
  'AGORA_APP_ID', 'AGORA_APP_CERTIFICATE', 'AGORA_FREE_MINUTES',
  'TENCENT_SDK_APP_ID', 'TENCENT_SECRET_KEY', 'TENCENT_ADVANCED_PERMISSION_ENABLED',
  'TENCENT_FREE_MINUTES', 'TENCENT_FREE_UNTIL', 'VOICE_PROVIDER_ORDER',
  'VOICE_QUOTA_CYCLE', 'TURN_SHARED_SECRET', 'TURN_URLS',
];

export class FavyBackend extends DurableObject {
  starting;

  async fetch(request) {
    if (!this.env.FIREBASE_SERVICE_ACCOUNT_JSON || !this.env.SUPABASE_DATABASE_URL) {
      return unavailable('database-credentials-missing');
    }

    try {
      this.starting ??= this.waitForBackend().finally(() => { this.starting = undefined; });
      await this.starting;
      const url = new URL(request.url);
      url.protocol = 'http:';
      url.host = 'container';
      const forwarded = new Request(url, request);
      forwarded.headers.delete('host');
      return await this.ctx.container.getTcpPort(port).fetch(forwarded);
    } catch {
      return unavailable('backend-unavailable');
    }
  }

  async waitForBackend() {
    const container = this.ctx.container;
    if (!container.running) {
      const env = { PORT: String(port) };
      for (const key of forwardedVariables) {
        if (typeof this.env[key] === 'string') env[key] = this.env[key];
      }
      container.start({ image: container.images.base, enableInternet: true, env });
    }

    const deadline = Date.now() + startupTimeoutMs;
    const backend = container.getTcpPort(port);
    while (Date.now() < deadline) {
      try {
        const response = await backend.fetch('http://container/health', {
          signal: AbortSignal.timeout(1500),
        });
        await response.body?.cancel();
        // The port is ready. The proxied health response reports database state.
        return;
      } catch {
        await scheduler.wait(250);
      }
    }
    throw new Error('Container did not start');
  }
}

function unavailable(error) {
  return Response.json({ error }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
}

export default {
  fetch(request, env) {
    return env.FAVY_BACKEND.getByName('staging').fetch(request);
  },
};
