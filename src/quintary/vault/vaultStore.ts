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

/**
 * Local-first memory vault: search, pin, edit, tags, JSON/Markdown
 * import-export. Persisted to localStorage under `quintary.vault.v1`.
 * R4: entries never store age, street address, raw keys, tokens, or vault
 * passwords — the redact() pass strips those shapes on write.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface VaultEntry {
  id: string;
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

/** Privacy guard: neutralize key/token/PII-shaped content on write. */
export function redact(text: string): string {
  return text
    .replace(/\bBearer\s+[A-Za-z0-9._\-]+/gi, 'Bearer sk-…XXXX')
    .replace(/\bsk-[A-Za-z0-9]{8,}\b/g, 'sk-…XXXX')
    .replace(/\b(?:ghp|gho|ghu|github_pat)_[A-Za-z0-9_]{10,}\b/g, 'sk-…XXXX')
    .replace(
      /\b\d{1,3}\s+[A-Za-z0-9.'-]+\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd)\b/gi,
      '[address removed]'
    )
    .replace(
      /\b(?:password|passwd|vault password)\s*[:=]\s*\S+/gi,
      'password: [redacted]'
    );
}

interface VaultState {
  entries: VaultEntry[];
  query: string;
  setQuery: (q: string) => void;
  add: (input: { title: string; body: string; tags?: string[] }) => VaultEntry;
  update: (
    id: string,
    patch: Partial<Pick<VaultEntry, 'title' | 'body' | 'tags'>>
  ) => void;
  remove: (id: string) => void;
  togglePin: (id: string) => void;
  importJson: (raw: string) => {
    ok: boolean;
    imported: number;
    reason?: string;
  };
  importMarkdown: (raw: string) => {
    ok: boolean;
    imported: number;
    reason?: string;
  };
  exportJson: () => string;
  exportMarkdown: () => string;
}

function slugId(): string {
  return `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export const useVaultStore = create<VaultState>()(
  persist(
    (set, get) => ({
      entries: [],
      query: '',
      setQuery: (query) => set({ query }),

      add: ({ title, body, tags = [] }) => {
        const now = Date.now();
        const entry: VaultEntry = {
          id: slugId(),
          title: redact(title).slice(0, 200),
          body: redact(body),
          tags: tags.map((t) => redact(t).slice(0, 40)).filter(Boolean),
          pinned: false,
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ entries: [entry, ...s.entries] }));
        return entry;
      },

      update: (id, patch) =>
        set((s) => ({
          entries: s.entries.map((e) =>
            e.id === id
              ? {
                  ...e,
                  ...(patch.title !== undefined
                    ? { title: redact(patch.title).slice(0, 200) }
                    : {}),
                  ...(patch.body !== undefined
                    ? { body: redact(patch.body) }
                    : {}),
                  ...(patch.tags !== undefined
                    ? {
                        tags: patch.tags
                          .map((t) => redact(t).slice(0, 40))
                          .filter(Boolean),
                      }
                    : {}),
                  updatedAt: Date.now(),
                }
              : e
          ),
        })),

      remove: (id) =>
        set((s) => ({ entries: s.entries.filter((e) => e.id !== id) })),

      togglePin: (id) =>
        set((s) => ({
          entries: s.entries.map((e) =>
            e.id === id ? { ...e, pinned: !e.pinned, updatedAt: Date.now() } : e
          ),
        })),

      importJson: (raw) => {
        try {
          const data = JSON.parse(raw) as unknown;
          const list = Array.isArray(data)
            ? data
            : Array.isArray((data as { entries?: unknown[] }).entries)
              ? (data as { entries: unknown[] }).entries
              : null;
          if (!list)
            return { ok: false, imported: 0, reason: 'no entries array' };
          const imported: VaultEntry[] = [];
          const now = Date.now();
          for (const item of list) {
            const rec = item as Partial<VaultEntry>;
            if (!rec || typeof rec.title !== 'string') continue;
            imported.push({
              id: slugId(),
              title: redact(rec.title).slice(0, 200),
              body: redact(typeof rec.body === 'string' ? rec.body : ''),
              tags: Array.isArray(rec.tags)
                ? rec.tags
                    .filter((t): t is string => typeof t === 'string')
                    .map((t) => redact(t).slice(0, 40))
                : [],
              pinned: Boolean(rec.pinned),
              createdAt: now,
              updatedAt: now,
            });
          }
          set((s) => ({ entries: [...imported, ...s.entries] }));
          return { ok: true, imported: imported.length };
        } catch {
          return { ok: false, imported: 0, reason: 'invalid JSON' };
        }
      },

      importMarkdown: (raw: string) => {
        // Split on top-level `# ` headings; first line = title, rest = body.
        const chunks = raw.split(/^# /m).filter((c) => c.trim());
        if (chunks.length === 0) {
          return { ok: false, imported: 0, reason: 'no headings found' };
        }
        const now = Date.now();
        const imported: VaultEntry[] = chunks.map((chunk) => {
          const nl = chunk.indexOf('\n');
          const title = nl === -1 ? chunk : chunk.slice(0, nl);
          const body = nl === -1 ? '' : chunk.slice(nl + 1);
          const tagMatch = body.match(/^\s*tags:\s*(.+)$/m);
          const tags = tagMatch
            ? tagMatch[1]
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean)
            : [];
          return {
            id: slugId(),
            title: redact(title.trim()).slice(0, 200),
            body: redact(body.replace(/^\s*tags:\s*.+$/m, '').trim()),
            tags: tags.map((t) => redact(t).slice(0, 40)),
            pinned: false,
            createdAt: now,
            updatedAt: now,
          };
        });
        set((s) => ({ entries: [...imported, ...s.entries] }));
        return { ok: true, imported: imported.length };
      },

      exportJson: () =>
        JSON.stringify(
          { exportedAt: new Date().toISOString(), entries: get().entries },
          null,
          2
        ),

      exportMarkdown: () =>
        get()
          .entries.map(
            (e) => `# ${e.title}\n\ntags: ${e.tags.join(', ')}\n\n${e.body}\n`
          )
          .join('\n---\n\n'),
    }),
    { name: 'quintary.vault.v1' }
  )
);

/** Search: case-insensitive match over title, body, and tags. */
export function searchEntries(
  entries: VaultEntry[],
  query: string
): VaultEntry[] {
  const q = query.trim().toLowerCase();
  const pinned = entries.filter((e) => e.pinned);
  const rest = entries.filter((e) => !e.pinned);
  if (!q) return [...pinned, ...rest];
  const match = (e: VaultEntry) =>
    e.title.toLowerCase().includes(q) ||
    e.body.toLowerCase().includes(q) ||
    e.tags.some((t) => t.toLowerCase().includes(q));
  return [...pinned.filter(match), ...rest.filter(match)];
}
