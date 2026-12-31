# RalphX gateway

A single-user localhost server for the X Layer block summary agent.

Follow the [workspace setup](https://github.com/ralphxagents/ralphx#run-the-alpha) first. Run `npm test` here to exercise registration, grant, report, revoke, rollback and tamper checks with a mock provider.

For live reports, copy `.env.example` to `.env`, set your OpenRouter API key and model ID, then run `npm start`. Keep credentials on the server. Live requests can incur charges. The server reads the latest block via curl and sends block statistics to the provider.

Use one tab at http://127.0.0.1:4173. The journal and five-request budget live in memory. Restart the server for a fresh session after reloading. Keep this service on localhost. It has no persistent account authentication or durable spending controls.
