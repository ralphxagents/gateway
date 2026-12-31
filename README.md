# RalphX gateway

A single-user localhost server for the X Layer block summary agent.

Follow the [workspace setup](https://github.com/ralphxagents/ralphx#run-the-alpha) first. Run `npm test` here to exercise registration, grant, report, revoke, rollback and tamper checks with a mock provider.

For live reports, copy `.env.example` to `.env`, set the HTTPS chat completions URL, API key and model ID, then run `npm start`. Keep credentials on the server. Live requests can incur charges. The server reads the latest block via RPC and sends block statistics to the provider.

Use one tab at http://127.0.0.1:4173. The journal and five-request budget live in memory. Restart the server for a fresh session after reloading. Keep this service on localhost. It has no persistent account authentication or durable spending controls.

## Private hosting pilot

Before upgrading an existing installation, add AI_CHAT_URL (the full trusted HTTPS URL ending in `/chat/completions`), AI_API_KEY and AI_MODEL to the private environment. Reuse your existing key and model. Keep the same RALPHX_ACCESS_TOKEN. For new installations, `bash setup.sh` creates the file without testing credentials.

Use Node 24 and install the core repository alongside gateway. Run npm ci in both. Start hosted.mjs in a single process behind an HTTPS reverse proxy that forwards the Authorization header. The application listens on loopback using PORT or 4173. Keep the project outside the public document root.

Set AI_CHAT_URL, AI_API_KEY and AI_MODEL in the hosting environment. Generate RALPHX_ACCESS_TOKEN separately with openssl rand -hex 32 and keep it server-side. Never put these values in a browser bundle or repository.

This is a private API for a trusted server client. Browser requests with an Origin header are rejected. Send application/json POST requests with Bearer authentication. Start /session once, then send the returned session in X-Session. Send each signed journal increment to /sync before requesting /report with an empty JSON object. Sync revocations immediately. Only the latest accepted history in this process is enforced.

One session per process. Restarting loses all history and resets the five-call quota. Calls are spaced at least 15 seconds apart. These controls do not enforce a monetary budget. A request already sent to the provider can incur charges even if access is revoked before its response arrives. The private session routes are separate from the browser endpoint below.

### cPanel Passenger

For the private pilot, select Node 24 in Production mode. Use gateway/passenger as application root and app.cjs as startup file. Map only the API subdomain. Keep gateway/.env outside the document root. Install dependencies in gateway and the sibling ralphx repository, not in passenger. An unauthenticated request returns 401. This confirms the private access gate, not an inference call.

### Browser analysis pilot

POST /analysis/status advertises support without calling the model. POST /analysis checks a signed journal and a separate short-lived intent bound to its head. The server fetches the latest public block itself. Only block statistics go to the model. The returned height and hash identify the analyzed block.

Anyone can create a local identity. Origin filtering is not user authentication. The shared public quota is one attempt per grant, one per UTC minute and five per UTC day, including upstream failures. Atomic reservations persist across restarts under .usage outside the public directory. Keep this directory intact. The public endpoint checks the supplied grant at request time. Revoking in the tab cancels the browser request, but cannot recall a request already sent to the provider. Never expose the private bearer token in the browser.

### Wallet Watch

Run bash install-monitor.sh in the gateway directory on a Node 24 host with node:sqlite. This requests a Passenger reload, preserves existing cron entries and adds one minute polling. Check the printed entry in cPanel if shell cron is disabled. Remove only the monitor.mjs entry to disable scheduling.

The public /agents endpoint is separate from the signed block reader. A browser stores a random workspace token locally. Anyone with this token can access that workspace. Do not share it. No wallet signing or private keys are needed. Use one local filesystem for all workers. Up to 12 active monitors share the server. Each workspace holds three agents. Data is purged on a worker tick seven days after expiry. AI summaries share the public budget with block analysis. One report attempt per agent.

The worker checks native balance and sender nonce four blocks behind tip. It locates changed blocks by binary search and counts successful top-level value transfers with a destination. No ERC-20, internal transfers or contract creation. Checks are best effort. Busy wallets, RPC outages, reorgs or missed ticks can leave gaps, especially near expiry. View coverage using the last checked block. Alerts are in-app only.
