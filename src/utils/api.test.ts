import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchApiJson } from '../lib/api';

test('fetchApiJson parses a successful JSON response', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;

  try {
    const result = await fetchApiJson<{ ok: boolean }>('/api/health');
    assert.equal(result.ok, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchApiJson explains when a host returns a page instead of JSON', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response('The page could not be found', {
      status: 404,
      headers: { 'content-type': 'text/plain' },
    })) as typeof fetch;

  try {
    await assert.rejects(
      fetchApiJson('/api/health'),
      /returned a non-JSON response.*instead of the API/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchApiJson uses an API error message from a JSON error response', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: 'CoinGecko is rate limited' }), {
      status: 502,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;

  try {
    await assert.rejects(
      fetchApiJson('/api/desk'),
      /CoinGecko is rate limited/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
