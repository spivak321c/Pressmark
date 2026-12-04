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

/**
 * Lazy initialization keeps module-import/bootstrap failures inside the
 * handler, where they can be logged and returned as JSON instead of killing
 * the Vercel function before it can respond.
 */
export default async function handler(req: Request, res: Response): Promise<void> {
  try {
    const app = await loadApiApp();

    await new Promise<void>((resolve, reject) => {
      const complete = () => resolve();
      res.once('finish', complete);
      res.once('close', complete);

      try {
        app(req, res);
      } catch (error) {
        reject(error);
      }
    });
  } catch (error) {
    console.error('[Pressmark] API function initialization/request failed', error);

    if (!res.headersSent) {
      res.status(500).json({
        error: 'Pressmark API failed to initialize or handle this request.',
        requestId: req.header('x-vercel-id') || undefined,
        detail:
          process.env.NODE_ENV === 'development' && error instanceof Error
            ? error.message
            : undefined,
      });
    }
  }
}
