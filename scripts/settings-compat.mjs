// Keep the Host's volatile Config and transform validators. Only the Client's
// projection needs adapting; persistence still uses the shared ConfigForm queue.
class OpenAICodexConfigForm {
  constructor(form, mirror) {
    this.form = form;
    this.mirror = mirror;
  }

  getSnapshot() {
    // DSH cannot rehydrate our Host-only transform callbacks. Its derived form may stay
    // loading, unavailable (after a remount), or hold an older accepted value.
    // Read the actual redacted settings.describe response in all three cases.
    const snapshot = this.mirror.getSnapshot();
    if (this.projected && snapshot === this.source) return this.projected;
    const { view } = snapshot;
    const row = view?.namespaces.find(candidate => candidate.ns === OPENAI_CODEX_SETTINGS_NAMESPACE);
    const value = row && decodeOpenAICodexSettings(row.value);
    this.source = snapshot;
    if (value === undefined || !Number.isSafeInteger(row.revision) || row.revision < 0) {
      const loading = !view && !snapshot.error && (snapshot.status === 'idle' || snapshot.status === 'loading');
      return this.projected = { status: loading ? 'loading' : 'unavailable', writable: false };
    }
    return this.projected = {
      status: 'ready', value, base: row.base, user: row.user,
      revision: row.revision, writable: view.writable === true
    };
  }

  subscribe(listener) {
    return this.mirror.subscribe(listener);
  }

  async mutate(ops, expectedRevision) {
    const current = this.getSnapshot();
    if (!current.writable || current.revision !== expectedRevision ||
        !ops.every(({ op, path }) => (op === 'set' || op === 'unset') &&
          Array.isArray(path) && path.length === 1 && CONFIG_FIELDS.includes(path[0]))) {
      throw new Error('Settings change not permitted or stale');
    }
    // A refusal reloads the mirror but resolves false, even when another
    // editor happened to submit the same value. Never report that as success.
    if (!await this.form.mutate(ops, expectedRevision)) throw new Error('Settings change refused');
    return true;
  }
}

export function fixSettings({ host, client }) {
  const marker = '//#region src/client/config-form.ts';
  const start = client.indexOf(marker);
  const end = client.indexOf('//#endregion', start);
  if (start < 0 || client.lastIndexOf(marker) !== start || end < 0 ||
      !client.slice(start, end).includes('OpenAICodexConfigForm')) {
    throw new Error('Missing or ambiguous Connect config-form region');
  }
  client = client.slice(0, start) + marker + '\n' + OpenAICodexConfigForm.toString() + '\n\t\t' + client.slice(end);
  return { host, client };
}
