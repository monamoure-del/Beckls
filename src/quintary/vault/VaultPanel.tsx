// ========= Copyright 2025-2026 @ Eigent.ai All Rights Reserved. =========
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
// ========= Copyright 2025-2026 @ Eigent.ai All Rights Reserved. =========

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useMemo, useRef, useState } from 'react';
import { searchEntries, useVaultStore, type VaultEntry } from './vaultStore';

function EntryCard({
  entry,
  onEdit,
}: {
  entry: VaultEntry;
  onEdit: (id: string, patch: { title?: string; body?: string }) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(entry.title);
  const [body, setBody] = useState(entry.body);
  const togglePin = useVaultStore((s) => s.togglePin);
  const remove = useVaultStore((s) => s.remove);

  return (
    <article className="q-card">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 8,
          alignItems: 'flex-start',
        }}
      >
        <h3 style={{ margin: 0 }}>
          {entry.pinned ? '▣ ' : '▢ '}
          {entry.title || '(untitled)'}
        </h3>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className="q-btn"
            onClick={() => togglePin(entry.id)}
            aria-label={entry.pinned ? 'Unpin entry' : 'Pin entry'}
          >
            pin
          </button>
          <button
            type="button"
            className="q-btn"
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? 'close' : 'edit'}
          </button>
          <button
            type="button"
            className="q-btn"
            onClick={() => remove(entry.id)}
            aria-label="Delete entry"
          >
            del
          </button>
        </div>
      </div>

      {editing ? (
        <div style={{ marginTop: 8 }}>
          <input
            className="q-input"
            value={title}
            aria-label="Entry title"
            onChange={(e) => setTitle(e.target.value)}
          />
          <textarea
            className="q-textarea"
            style={{ marginTop: 6, minHeight: 90 }}
            value={body}
            aria-label="Entry body"
            onChange={(e) => setBody(e.target.value)}
          />
          <button
            type="button"
            className="q-btn q-btn-primary"
            style={{ marginTop: 6 }}
            onClick={() => {
              onEdit(entry.id, { title, body });
              setEditing(false);
            }}
          >
            save
          </button>
        </div>
      ) : (
        <p style={{ whiteSpace: 'pre-wrap' }}>{entry.body}</p>
      )}

      {entry.tags.length > 0 ? (
        <div className="q-tag-row">
          {entry.tags.map((t) => (
            <span key={t} className="q-tag">
              {t}
            </span>
          ))}
        </div>
      ) : null}
      <p className="q-muted-note" style={{ marginTop: 6 }}>
        updated {new Date(entry.updatedAt).toLocaleString()}
      </p>
    </article>
  );
}

function VaultInner() {
  const {
    entries,
    query,
    setQuery,
    add,
    update,
    importJson,
    importMarkdown,
    exportJson,
    exportMarkdown,
  } = useVaultStore();
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newTags, setNewTags] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(
    () => searchEntries(entries, query),
    [entries, query]
  );

  const doExport = (kind: 'json' | 'md') => {
    const text = kind === 'json' ? exportJson() : exportMarkdown();
    const blob = new Blob([text], {
      type: kind === 'json' ? 'application/json' : 'text/markdown',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quintary-vault.${kind === 'json' ? 'json' : 'md'}`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(`Exported ${entries.length} entries as ${kind.toUpperCase()}.`);
  };

  const doImport = async (file: File) => {
    const raw = await file.text();
    const result = file.name.endsWith('.md')
      ? importMarkdown(raw)
      : importJson(raw);
    setNotice(
      result.ok
        ? `Imported ${result.imported} entries.`
        : `Import failed: ${result.reason ?? 'unknown error'}`
    );
  };

  return (
    <div className="q-panel-scroll">
      <div
        className="q-hud-bar"
        style={{ border: 'none', padding: '0 0 10px' }}
      >
        <span>
          <strong>VAULT</strong> · {entries.length} entries · local-first
        </span>
        <span className="q-nav-hud">search · pin · edit · tags · i/o</span>
      </div>

      {notice ? (
        <div className="q-error-banner" role="status">
          {notice}
        </div>
      ) : null}

      <div className="q-field">
        <label htmlFor="q-vault-search">search</label>
        <input
          id="q-vault-search"
          className="q-input"
          value={query}
          placeholder="title, body, or tag…"
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="q-card">
        <h3>new entry</h3>
        <input
          className="q-input"
          placeholder="title"
          aria-label="New entry title"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
        />
        <textarea
          className="q-textarea"
          style={{ marginTop: 6, minHeight: 70 }}
          placeholder="body"
          aria-label="New entry body"
          value={newBody}
          onChange={(e) => setNewBody(e.target.value)}
        />
        <input
          className="q-input"
          style={{ marginTop: 6 }}
          placeholder="tags, comma separated"
          aria-label="New entry tags"
          value={newTags}
          onChange={(e) => setNewTags(e.target.value)}
        />
        <button
          type="button"
          className="q-btn q-btn-primary"
          style={{ marginTop: 8 }}
          disabled={!newTitle.trim()}
          onClick={() => {
            add({
              title: newTitle,
              body: newBody,
              tags: newTags
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean),
            });
            setNewTitle('');
            setNewBody('');
            setNewTags('');
            setNotice('Entry added.');
          }}
        >
          add
        </button>
      </div>

      <div
        style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}
      >
        <button
          type="button"
          className="q-btn"
          onClick={() => doExport('json')}
        >
          export json
        </button>
        <button type="button" className="q-btn" onClick={() => doExport('md')}>
          export md
        </button>
        <button
          type="button"
          className="q-btn"
          onClick={() => fileRef.current?.click()}
        >
          import…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.md,.markdown"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void doImport(f);
            e.target.value = '';
          }}
        />
      </div>

      {filtered.length === 0 ? (
        <p className="q-muted-note">No entries match.</p>
      ) : (
        filtered.map((entry) => (
          <EntryCard
            key={entry.id}
            entry={entry}
            onEdit={(id, patch) => update(id, patch)}
          />
        ))
      )}
    </div>
  );
}

/** Vault render errors are isolated from Love chat (§4 ErrorBoundary). */
export default function VaultPanel() {
  return (
    <ErrorBoundary
      fallback={
        <div className="q-panel-scroll q-error-banner">
          Vault failed to render. Your Love chat session is unaffected.
        </div>
      }
    >
      <VaultInner />
    </ErrorBoundary>
  );
}
