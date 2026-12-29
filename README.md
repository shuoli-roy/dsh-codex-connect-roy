# DSH-Codex Connect — 0.2.1-roy.20

An independently maintained local plugin providing the `openai-codex` model connection through ChatGPT OAuth. The visible name is **DSH-Codex Connect**; the package name is `dsh-codex-connect-roy`. This is a modified branch, not an official DSH or OpenAI component. Original licenses and attribution remain in `LICENSE` and `NOTICE`.

## Recovering a saved Ultra or Persistent selection

In the affected conversation, open the model menu beside the message box and choose a **reasoning effort** from the updated list or **Provider default** if offered. DSH may still show the old ID in the caption. Clicking the already-selected model alone does not clear it. If there is no effort row, select another model on the same connection, then switch back before sending. Check the saved default used by new sessions, too. An active step keeps its original selection. You do not need to sign out, delete the model cache, switch to a paid API key or start a new chat. The update never rewrites session history or your saved defaults.

## Continuing a conversation (roy.18)

Wait for the previous request to finish. Switch connections, then reselect the matching model and an available reasoning effort in the **same conversation**. The portable history is sent to the selected service on the next request. The API accepts regular attachment and tool-result images through DSH's normal image limits. Connect keeps tool calls paired with their results, projects developer updates for the pinned SDK and never treats foreign reasoning as assistant text. These projections do not rewrite saved history. Only the original mode can use its native replay metadata.

A native ChatGPT compaction may retain user inputs plus an encrypted summary, not the original conversation. The encrypted summary and embedded images without a DSH attachment reference cannot transfer. Connect keeps the surviving user text and later history and marks this gap in the request. Reattach older images or switch back to ChatGPT for the original native checkpoint. Ordinary text summaries remain portable. Project access, supported parameters, context limits and billing still apply.

## One connection and one Models tab

Open **Settings > DSH-Codex Connect > Account & quota** (the same page is reachable from the Plugins page entry for this bundle) on the local Desktop or authenticated loopback browser. Choose **ChatGPT subscription** or **OpenAI API**. This changes the active catalog for Connect, not Relay. When using the API, save the key here, then go to **Models**. In either mode choose **Fetch models**, check the models you want and save. Choose a model and effort in the conversation under **DSH-Codex Connect**. API calls are billed separately. The network and capability settings are for ChatGPT, not the API connection.

Your existing mode is retained. On first use without a stored mode, Connect defaults to ChatGPT until you explicitly switch. Existing API keys and model selections are retained. Re-select a model after switching or upgrading an old API session. The legacy provider is no longer registered. API choices show an API suffix and use `api.` internally to prevent an old subscription choice from silently authorizing a paid API call. The prefix is never sent to OpenAI. Switching does not write a default, log out, revoke keys or change running calls. The selected mode persists, even with no API key. A missing or deselected API model does not fall back to ChatGPT. Finish active work before switching.

Settings use the current redacted DSH settings description rather than a stale unavailable projection following hot replacement. Writes still require the original writable Host form, current revision and Host validation.

## OpenAI API key

- There is no manual model-ID field. **Fetch models** explicitly calls `GET https://api.openai.com/v1/models` with the saved key; opening the panel or setting a key never calls that endpoint. The returned list is filtered to Responses-capable chat models (lowercase `gpt-*` and `o[1-9]*`, excluding embeddings, moderation, TTS, transcription, translation, audio, realtime, image, DALL-E, Whisper, search and deep-research models), deduplicated and sorted. Each known model shows its ID, name, context size and read-only reasoning levels. Unknown IDs returned by OpenAI are still listed with `name = id` and no effort metadata; they are sent with conservative local limits (32,768 context, 4,096 output, text only, no advertised reasoning effort), not verified capabilities.
- Curated metadata covers the gpt-6 family: `gpt-6.3-astra`, `gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6-astra` and `gpt-6.1-sol` advertise low through max; `gpt-6.1-terra`, `gpt-6-sol` and `gpt-6-luna` also advertise Off (`none` on the wire). All eight are listed with 1,050,000 context and 128,000 max output. Models already known to the pinned pi-ai 0.85.1 SDK (`gpt-5.x`, o-series, older models) use the SDK's metadata and thinking-level map, with documented capacity corrections for `gpt-5.4`, `gpt-5.5` and the `gpt-5.6` family (1,050,000 context, 128,000 output) and the `gpt-5.6` alias (which routes to GPT-5.6 Sol). Dated snapshots of a known model (for example `gpt-5.5-2026-04-23`) inherit its base capabilities. Ultra and Persistent are account-roster efforts and are never exposed on the API route. Where Off is advertised it serializes to reasoning effort `none`; where Off is not documented, choosing Off is refused rather than silently clamped. Reasoning levels appear only from model metadata; a model that is not reasoning-capable offers no effort control.
- The DSH picker preselects the documented default `Medium` for the curated GPT-6 family and for GPT-5.5/GPT-5.6, because the SDK would otherwise serialize their provider-default as Off/none. GPT-5.1/5.2/5.4 default to Off/none and retain provider-default Off behavior. This default is applied only in resolved model metadata, not to the saved selection or to other providers.
- Only the selected API models are advertised and listed in the picker. Selecting or deselecting models emits `llm/models-updated` so DSH refreshes the catalog. Updating the key preserves the saved selection; legacy `save` requests with one model still map to a one-model selection. Deselecting a model stops offering it on this route. **Remove API key** requires confirmation and stops future requests; it does not revoke a key at OpenAI or cancel in-flight calls. Select another route for sessions that still refer to a removed model.
- Stored separately in the DSH credentials service (`dsh-codex-connect-roy/roy-openai-api`, `api-key` record), never in Connect configuration or a shared environment reference. The current selection is stored in the record's private `env.MODEL_IDS` JSON array; a single selection also keeps legacy `env.MODEL_ID`. Existing records that only contain `MODEL_ID` remain readable. The default DSH local credential file is not an encrypted vault: protect it against other programs and agents with filesystem access as your OS user. Do not paste keys into chat or logs. No agent tool reads or changes the key. Normal status and model-list responses never include a key. In OpenAI API mode, choose **Show full key** to read the saved key into a temporary read-only field; click the field to select it. This is a separate owner action, not a model call. Hide it manually or wait 30 seconds; switching tabs, hiding the page or leaving the window also clears it. Avoid screen sharing while it is visible. Key management requires the signed owner browser, a loopback-only listener, no trusted remote authorities and DSH's current admission and record APIs. If unavailable, use the local Desktop build with those services.
- The panel never displays API usage, balance or remaining-quota bars; a static billing note is shown. It does not set a default model, default effort or selection automatically. Unknown metadata is labelled instead of being presented as verified.
- Requests use the official `https://api.openai.com/v1/responses` endpoint only. No redirects, custom API origins, account tokens, ambient API keys, Codex proxy setting, Fast Mode or subscription model catalog are used for this route. The model-list request also uses only `https://api.openai.com/v1/models`, with redirects disabled, no credentials mode, a bounded response size and a hard 15-second deadline. Transport failures map to fixed safe errors (`API_KEY_REQUIRED` 409, `API_KEY_REJECTED` 401, `RATE_LIMITED` 429, `MODELS_UNAVAILABLE` 502); raw upstream errors and keys are not returned by discovery or inference. Inference errors distinguish preparation, HTTP status, supported error categories, transport and stream failures without reflecting the upstream body. The existing ChatGPT-only controls below remain separate.

## Model discovery and selection (ChatGPT)

Open **Settings > DSH-Codex Connect > Models** (also available from the Plugins page) and use **Fetch models** to retrieve the account's current upstream model catalog.

An explicit refresh first queries the official npm registry for the current Codex client version, then calls the authenticated upstream model endpoint with that protocol version. It does not install or execute a local Codex CLI. New valid model IDs are not restricted to a bundled allowlist. Upstream names and supported metadata are retained; missing context limits are labelled as conservative local estimates rather than invented upstream capacities.

Review the returned models and explicitly save your selection. Fetching alone does not enable every discovered model or change the default model. Configured models that are missing from the latest account response remain identifiable as unavailable instead of being silently removed or presented as freshly verified. Account permissions, rollout, quotas and remote availability are controlled by the upstream service; a model name mentioned in a release or test is not proof that the account can use it.

A failed refresh shows an error and retains the dated last successful catalog as cached data. It is not reported as a new successful fetch. Switching accounts must not expose another account's cached model roster.

## Reasoning effort (roy.20)

The account model list describes the Codex client, not just Connect's Responses endpoint. An account may advertise Ultra or Persistent even though this endpoint rejects them. Both ChatGPT and API mode now offer only the exact model's supported subset of Off (`none` on the wire), Minimal, Low, Medium, High, Xhigh and Max. The plugin filters fresh results and older cached rosters on read, including the read-only **Reasoning levels** line in Models. **Fetch models** is optional when the catalog is stale. It neither enables new models nor adds unsupported levels.

After saving the model selection, choose an effort in the DSH composer. DSH 0.4.0-rc.1 validates the selected ID against Connect's resolved model. A stale or unsupported explicit effort is rejected locally with `UNSUPPORTED_REASONING_EFFORT`, not retried at another level or sent as the provider default. The account route and API route keep separate model capabilities and billing. A catalog entry is not a guarantee of account availability.

The public model catalog contains only bundled capacities. Account-specific model data and settings operations require the live owner Peer already authenticated by the DSH WebServer, plus the existing origin checks. Connect does not re-authenticate that Peer. API-key management still requires the local, loopback-only session.

## Existing features and boundaries

- Existing account, quota, Fast Mode, proxy, search, image and native context-management features remain available with their current explicit settings. Account quota bars are unchanged; the OpenAI API route shows no usage or balance bars.
- Installing, opening settings or refreshing the catalog does not change the default model or automatically enable optional capabilities.
- The removed Adaptive Task module, Existing task controls, upstream update promotions and Copy for Agent are not restored.
- Credentials remain in their existing store. The npm metadata request does not receive the account token; the optional API model-list request receives only the API key and calls only the official OpenAI endpoint.
- Disabling the bundle removes the `openai-codex` provider without deleting credentials, generated images or session history.

Plugin Manager descriptions are available in English and Chinese. With the optional UI Enhancement settings hub, open **Settings → Plugin settings → DSH-Codex Connect**. Standalone, use **Settings → DSH-Codex Connect**. Connect's own settings registration is unchanged.

## Installation and upgrade

Install the matching `dsh-codex-connect-roy-0.2.1-roy.20.tgz` through **Plugins > Add plugin** or DSH Plugin Manager. Use a stable Windows-local archive and retain the archive currently referenced by the profile. Update the same bundle; do not enable the old `dsh-codex-connect` package alongside it because both register the same provider.

Do not edit profile manifests or patches, manually delete installed modules, sign out or remove credentials to upgrade. Follow the manager's `application`, `warnings` and `nextStep`. If a fresh module generation requires restart, wait until active requests, tools and background tasks have finished. A saved package version or unchanged slot ID alone is not proof that an already-open browser is running the new code.

## Compatibility and development

The supported DSH range is declared by `package.json#engines.dsh`: `^0.4.0-rc.1`. This release targets DSH Desktop 0.4.0-rc.1 (Electron Node 24.22.3). It migrates the reserve fallback recovery to `agent/request-finish`, registers the settings page through the current `settings.section` factory while retaining the Models footer card, gates plugin HTTP routes with the WebServer's admitted owner Peer, selects the optional standalone search provider through the current volatile `web.config.searchProvider` route, and drops the obsolete `./invariant` companion export now that DSH removed its invariants service. Historical entries in `compatibility.json` describe previous build targets and do not prove future compatibility.

The supplied branch preserves the installed roy.10 distribution and applies scoped, editable model-catalog integrations. It is not a claim that the complete original TypeScript repository or its historical lint/browser test environment is included. The catalog regression tests use mock requests and do not read real account tokens, call the authenticated upstream service or overwrite user settings. Preserve the original bundled files and the new maintenance scripts when changing these integrations.

Supported maintenance commands:

- `node scripts/build-model-refresh.mjs` (rebuild the scoped integrations from `baseline`; also pins `lib/bin.js` to the package version)
- `node --test test/*.test.mjs` (mock-only regression tests)

Core catalog tests use Node built-ins. Component regressions additionally require React, React DOM and jsdom; the pre-existing workspace dependencies (React 18.3.1) were reused for this maintenance run, not installed into the user's profile. The shipped browser bundle bundles no React and receives React 19 from the DSH client module table. These are also exposed as `build`, `test` and `check` package scripts. The original upstream lint, full TypeScript and browser suites require the complete upstream repository and are not claimed as executed or supplied by this distribution.

When the pinned pi-ai package is available (for example via `CONNECT_TEST_PI_DIR`), `test/openai-api-payload.test.mjs` additionally drives the real pi-ai 0.85.1 OpenAI Responses serializer through the Connect adapter with synthetic credentials and an intercepted transport; without it that test is skipped. The separate `scripts/check-desktop-efforts.mjs` integration check runs under Desktop's Electron in Node mode with `DSH_INSTALL_DIR` and `CONNECT_TEST_PI_DIR` pointing to the installed DSH CLI and the matching pi-ai package root. It checks the real host adapter and catalog plus request serialization with synthetic fixtures and an intercepted transport; it does not start DSH or contact a model. The rebuild keeps the packaged roy.13 capitalization. The bundled CLI is not used by the DSH chat provider.

Run `scripts/check-desktop-api.mjs` with the same runtime and variables on Desktop 0.4.0-rc.1 to exercise its actual browser forwarder and PiAiAdapter. Synthetic credentials, an intercepted POST and mock tool events verify key-only save, explicit `/v1/models` refresh with filtering and safe error mapping, multi-model selection, Responses request encoding (including High/Max/Xhigh and Off→`none`), redaction and key removal without starting a server or contacting OpenAI.

`scripts/check-desktop-admission.mjs` uses the installed Cordis, Connection and Desktop authentication services with an in-memory test credential. It exercises Connect's generated HTTP registrations without a listener or profile. `scripts/check-continuity.mjs` checks attachment, tool and history handling across mode switches. These checks do not validate a live account.

Without browser control or an authenticated live model request, resource validation, mock tests and slot inspection do not constitute visual or end-to-end account acceptance.

## Data compatibility and license

The `openai-codex` provider ID, `llm-openai-codex` settings namespace, OAuth storage, image paths and native-compaction protocol markers remain data-compatibility interfaces. They are not upstream update-promotion channels.

The branch remains Apache-2.0 licensed with the original author and contributor notices retained. The small chain-link inventory icon is original artwork supplied under the same license; it is not an OpenAI logo.
