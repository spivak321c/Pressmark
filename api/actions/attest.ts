import { createApiApp } from '../_pressmark-app.js';

// Solana Actions requires a nested GET/POST endpoint. Give Vercel a concrete
// function entrypoint instead of relying on the catch-all route for this path.
export default createApiApp();
