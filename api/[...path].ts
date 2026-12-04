import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Request, Response } from 'express';
import type { Express } from 'express';

let appPromise: Promise<Express> | undefined;

async function loadApiApp(): Promise<Express> {
  if (!appPromise) {
    appPromise = import('../src/server/app')
      .then(({ createApiApp }) => createApiApp())
      .catch((error) => {
        // Do not cache a rejected bootstrap promise in a warm serverless instance.
        appPromise = undefined;
        throw error;
      });
  }
  return appPromise;
}

function getVercelRequestId(req: IncomingMessage): string | undefined {
  const value = req.headers['x-vercel-id'];
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Vercel passes Node IncomingMessage/ServerResponse objects. Express decorates
 * them only after app(req, res) starts, so bootstrap errors must use Node's
 * response methods rather than Express-only res.status()/res.json().
 */
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    const app = await loadApiApp();

    await new Promise<void>((resolve, reject) => {
      const complete = () => resolve();
      res.once('finish', complete);
      res.once('close', complete);

      try {
        app(req as Request, res as Response);
      } catch (error) {
        reject(error);
      }
    });
  } catch (error) {
    console.error('[Pressmark] API function initialization/request failed', error);

    if (!res.headersSent) {
      const payload = {
        error: 'Pressmark API failed to initialize or handle this request.',
        requestId: getVercelRequestId(req),
      };
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(payload));
    }
  }
}
