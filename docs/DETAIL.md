# DSH-Codex Connect — 0.3.0

Author: shuoli-roy · Repository: https://github.com/shuoli-roy/dsh-codex-connect · License: Apache-2.0

DSH-Codex Connect is an independently maintained local plugin that provides the OpenAI Codex model connection through ChatGPT OAuth, with an optional OpenAI API mode. It is a modified branch, not an official DSH or OpenAI component. The visible name is **DSH-Codex Connect**; the package name is `dsh-codex-connect`.

## Installation

1. Open the left sidebar **Plugins → Add plugin**.
2. Recommended: add the Git address pinned to a full 40-character commit:
   `git+https://github.com/shuoli-roy/dsh-codex-connect.git#<完整40位提交>`
   The repository's Releases pages provide the address with the actual full commit SHA.
3. Or download the `.tgz` from **Releases** and add it through the same entry. Git copies support one-click updates from the plugin page; `.tgz` and Release copies must be updated manually.

Before removing the old `dsh-codex-connect-roy` (0.2.1-roy.21) package, finish active requests and tasks and back up your DSH profile. Do not enable the old and new packages at the same time: both register the `openai-codex` provider. Existing login data and API keys are kept in their credential records; for compatibility with older data, the persistent credential key may still use the `dsh-codex-connect-roy/...` prefix. Existing configuration is therefore not automatically lost, but it should not be treated as a guaranteed one-click migration: profile overrides that cite the old module name may need to be adapted. This release does not rewrite or delete old login data.

## Settings and connection

Open **Plugins → DSH-Codex Connect** in the left sidebar. The plugin page contains the update panel and the connection editor. The old Settings → plugin settings entry is no longer used, and Settings → Models no longer contains a duplicate Connect editor.

- **Account & quota:** switch between **ChatGPT subscription** and **OpenAI API**, review the account and quota, and save the API key. The network and capability settings apply to ChatGPT, not to the API connection.
- **Models:** use **Fetch models**, select the models you want and save explicitly. Fetching alone does not enable every discovered model or change the default model. Both modes show only reasoning levels supported by the selected model, up to Max, including Off where the model advertises it; Ultra and Persistent are never offered. If an older conversation still shows an unsupported level, reselect an effort in that same conversation; clicking the already-selected model alone does not clear it.
- The mode is retained and defaults to ChatGPT until you explicitly switch. Switching does not sign you out, revoke keys or change running calls; finish active work first. API choices show an API suffix and use an `api.` internal prefix so a subscription choice cannot silently authorize a paid API call. Portable history is sent to the selected service on the next request; project access, supported parameters, context limits and billing still apply.
- **API key:** enter the key only in the masked Account field. It is stored separately in DSH's local credentials service, not in Connect configuration or a shared environment reference, and should never be pasted into chat. Saving a key does not change the default model. API mode shows no usage, balance or remaining-quota bar; API usage is billed separately from ChatGPT. Removing the key requires confirmation and does not revoke it at OpenAI.

## Updates

The plugin page reads this repository's GitHub tags and shows the current version and latest release. **Check again** refreshes the check. When a newer release exists and DSH reports that this copy came from the expected Git repository, **Update to vX** appears. DSH's native plugin manager briefly disables the plugin, removes the old copy, installs the commit-pinned Git spec and restores the previous version if installation fails. Some cases require restarting DSH; follow the page's restart prompt and wait for active work to finish.

Check results are cached for about an hour. Network or GitHub API rate-limit errors show a message and keep the Release downloads available; a failed check does not prove the installed version is current. For `.tgz` and Release copies, download the new archive from **Releases** and replace the bundle through DSH's plugin manager. Do not hand-edit the profile, delete installed modules, or sign out to upgrade.

## Security and data notes

- Use only a trusted DSH installation, account and local machine. The default DSH local credential file is not an encrypted vault; protect it against other programs and agents with access as your OS user. Never paste keys into chat or logs.
- Key management requires the signed-in owner browser, a loopback-only listener and DSH's current admission and record APIs. Normal status and model-list responses never include a key. **Show full key** is an explicit read-only action in API mode; hide it manually or wait 30 seconds, and avoid sharing your screen while it is visible.
- A failed catalog refresh keeps the last successful catalog as cached data and is not reported as fresh. Account permissions, rollout and quotas are controlled upstream; a model name in a release or test does not prove that the account can use it.
- Disabling the bundle removes the `openai-codex` provider without deleting credentials, generated images or session history. Existing account, quota, Fast Mode, proxy, search, image and native context-management features remain available under their current explicit settings.

## Attribution

Upstream: dsh-codex-connect by Frank Song and Yan-Zero/dsh-codex by Yan-Zero; contributor notices are retained. OAuth login and refresh code is derived from earendil-works/pi (@earendil-works/pi-ai 0.84.4, MIT). Update-state classification and version comparison are adapted from DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao). Licensed under Apache-2.0; LICENSE and NOTICE are retained. Author: shuoli-roy.
