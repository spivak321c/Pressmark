import { createApiApp } from '../src/server/app';

// Vercel Node function: keep API routes on the same Express implementation
// used by the standalone Cloud Run server.
export default createApiApp();
