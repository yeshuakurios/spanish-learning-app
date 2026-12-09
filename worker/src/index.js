// Worker entry point: API routes here, everything else is served from the built app.
import { handleApi } from './api.js';

export default {
  async fetch(request, env) {
    const api = await handleApi(request, env, Date.now());
    if (api) return api;
    return env.ASSETS.fetch(request);
  },
};
