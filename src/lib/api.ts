export async function fetchApiJson<T>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<T> {
  let response: Response;

  try {
    response = await fetch(input, init);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Network request failed';
    throw new Error(
      `Could not reach the Pressmark API (${detail}). Confirm the app's Node server is running and the deployment routes /api/* to it.`
    );
  }

  const body = await response.text();
  let payload: unknown;

  try {
    payload = body ? JSON.parse(body) : null;
  } catch {
    const requestUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.pathname
          : input.url;
    const endpoint = String(requestUrl).split('?')[0];
    const contentType = response.headers.get('content-type') || 'unknown content type';
    const preview = body.replace(/\\s+/g, ' ').trim().slice(0, 120);

    throw new Error(
      `Pressmark API route ${endpoint} returned a non-JSON response (HTTP ${response.status}, ${contentType}). The host is likely serving an HTML error/SPA page instead of the API. Deploy the Express API server and route /api/* to it. Response: ${preview}`
    );
  }

  if (!response.ok) {
    const data = payload as { error?: unknown; message?: unknown } | null;
    const message =
      (typeof data?.error === 'string' && data.error) ||
      (typeof data?.message === 'string' && data.message) ||
      `Pressmark API request failed with HTTP ${response.status}.`;
    throw new Error(message);
  }

  if (payload === null || payload === undefined) {
    throw new Error('Pressmark API returned an empty JSON response.');
  }

  return payload as T;
}
