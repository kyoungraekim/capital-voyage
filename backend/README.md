# Capital Voyage Stars backend
Same pattern as Pocha Tycoon: Cloudflare Worker (free) + KV binding DB.
Secrets via `wrangler secret put`: BOT_TOKEN, WEBHOOK_SECRET, ADMIN_SECRET. Never commit values.
Deploy: create KV, set wrangler.toml, `wrangler deploy`, setWebhook with secret_token,
then set STARS_API_BASE in index.html to the Worker URL and push.
BotFather: add /paysupport command.

## Multiplayer (auto-matching + room codes)
- Worker: `backend/multiplayer-worker.js` (Cloudflare Worker + KV polling)
- Bind KV namespace as `MP_KV`, deploy, set `window.CV_API_BASE` in index.html to the Worker URL.
- Queue matches 4 players, or starts after 15s with AI fill. Room codes are 6 chars; host start fills empty seats with AI.
- Until deployed, the client runs local simulation with AI fill.
