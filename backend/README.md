# Capital Voyage Stars backend
Same pattern as Pocha Tycoon: Cloudflare Worker (free) + KV binding DB.
Secrets via `wrangler secret put`: BOT_TOKEN, WEBHOOK_SECRET, ADMIN_SECRET. Never commit values.
Deploy: create KV, set wrangler.toml, `wrangler deploy`, setWebhook with secret_token,
then set STARS_API_BASE in index.html to the Worker URL and push.
BotFather: add /paysupport command.
