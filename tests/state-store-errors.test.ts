import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as getRun } from '@/app/api/run/route';
import { UpstashRedisStateStore } from '@/lib/state-store';
import { createInitialRunState } from '@/lib/tutor-engine';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Shared state store responses', () => {
  it('reads a normal stored session', async () => {
    const state = createInitialRunState('run_example');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ result: 0 }))
      .mockResolvedValueOnce(Response.json({ result: JSON.stringify(state) }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new UpstashRedisStateStore('https://redis.invalid', 'placeholder-token');
    expect(await store.get(state.runId)).toEqual(state);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not expose provider error details in the run API response', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.invalid');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'placeholder-token');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'PRIVATE_SENTINEL placeholder-token' })));
    const response = await getRun(new NextRequest('http://localhost/api/run'));
    expect(response.status).toBe(503);
    const body = await response.text();
    expect(body).toContain('Shared state store returned an error.');
    expect(body).not.toContain('PRIVATE_SENTINEL');
    expect(body).not.toContain('placeholder-token');
  });

  it('reports HTTP failures without exposing their response body', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.invalid');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'placeholder-token');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('PRIVATE_SENTINEL', { status: 503 })));
    const response = await getRun(new NextRequest('http://localhost/api/run'));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('PRIVATE_SENTINEL');
  });
});
