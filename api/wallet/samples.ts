import { createApiApp } from '../_pressmark-app.js';

// Vercel's explicit nested route forwards wallet sample requests to the
// shared Express router. Keep this path as a concrete function entrypoint.
export default createApiApp();
