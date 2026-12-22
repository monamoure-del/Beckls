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
import { useMemo, useState } from 'react';
import {
  LESSON_SEED,
  countTopicSlots,
  getSeedLockState,
  requestSeedWrite,
  type SeedDiffLine,
} from './curriculum';

function DiffPreview({ lines }: { lines: SeedDiffLine[] }) {
  return (
    <div className="q-diff" role="region" aria-label="Seed diff preview">
      {lines.map((line, i) => (
        <div
          key={i}
          className={
            line.kind === 'added'
              ? 'q-diff-add'
              : line.kind === 'removed'
                ? 'q-diff-del'
                : undefined
          }
        >
          {line.kind === 'added' ? '+ ' : line.kind === 'removed' ? '- ' : '  '}
          {line.text}
        </div>
      ))}
    </div>
  );
}

function LessonsInner() {
  const seed = LESSON_SEED;
  const lock = useMemo(() => getSeedLockState(seed), [seed]);
  const slotCount = useMemo(() => countTopicSlots(seed), [seed]);
  const [diff, setDiff] = useState<SeedDiffLine[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Simulated edit attempt: any write against the locked seed must surface
  // the diff preview and wait for explicit confirmation (§3 seedLock).
  const attemptEdit = () => {
    const mutated = {
      ...seed,
      seedVersion: seed.seedVersion + 1,
      lessons: seed.lessons.map((l, i) =>
        i === 0
          ? {
              ...l,
              slots: l.slots.map((s, j) =>
                j === 0 ? { ...s, title: 'EDITED_TITLE (pending confirm)' } : s
              ),
            }
          : l
      ),
    };
    const outcome = requestSeedWrite(mutated, { confirmed: false });
    if (outcome.status === 'blocked') {
      setDiff(outcome.diff.lines);
      setNotice(
        `seedLock v${outcome.diff.fromVersion} → v${outcome.diff.toVersion}: write blocked, review the diff below.`
      );
    }
  };

  const confirmEdit = () => {
    const mutated = {
      ...seed,
      seedVersion: seed.seedVersion + 1,
      lessons: seed.lessons.map((l, i) =>
        i === 0
          ? {
              ...l,
              slots: l.slots.map((s, j) =>
                j === 0 ? { ...s, title: 'EDITED_TITLE (pending confirm)' } : s
              ),
            }
          : l
      ),
    };
    const outcome = requestSeedWrite(mutated, { confirmed: true });
    if (outcome.status === 'applied') {
      setDiff(outcome.diff.lines);
      setNotice(
        `Confirmed write → v${outcome.diff.toVersion}. The shipped seed file itself is unchanged on disk until you export it.`
      );
    }
  };

  return (
    <div className="q-panel-scroll">
      <div
        className="q-hud-bar"
        style={{ border: 'none', padding: '0 0 10px' }}
      >
        <span>
          <strong>GOLDBERG</strong> · 12 lessons · {slotCount} topic slots
        </span>
        <span className="q-seedlock">
          seedLock v{lock.version} · {lock.hash}
        </span>
      </div>

      <p className="q-muted-note" style={{ marginBottom: 12 }}>
        Academic target: 10th-grade STEM + languages → European sports science /
        physiotherapy (STAPS · Sorbonne · Paris-Saclay) → football physiotherapy
        &amp; sports data analytics. Marathon: 23 May 2027, ≈5:30/km.
      </p>

      {notice ? (
        <div className="q-error-banner" role="status">
          {notice}
        </div>
      ) : null}
      {diff ? <DiffPreview lines={diff} /> : null}
      {diff ? (
        <div style={{ display: 'flex', gap: 8, margin: '10px 0 14px' }}>
          <button
            type="button"
            className="q-btn q-btn-primary"
            onClick={confirmEdit}
          >
            confirm write
          </button>
          <button
            type="button"
            className="q-btn"
            onClick={() => {
              setDiff(null);
              setNotice('Write declined — seed untouched.');
            }}
          >
            decline
          </button>
        </div>
      ) : null}

      {seed.lessons.map((lesson) => (
        <section key={lesson.index} className="q-card">
          <h3>
            {String(lesson.index).padStart(2, '0')} · {lesson.title}
          </h3>
          <div className="q-tag-row">
            {lesson.slots.map((slot) => (
              <span key={slot.id} className="q-tag" title={slot.id}>
                {slot.title === 'TODO_TITLE' ? (
                  <span className="q-todo">TODO_TITLE</span>
                ) : (
                  slot.title
                )}
              </span>
            ))}
          </div>
        </section>
      ))}

      <button type="button" className="q-btn" onClick={attemptEdit}>
        attempt seed edit (seedLock demo)
      </button>
    </div>
  );
}

/** Vault / curriculum errors are contained here — never crash Love chat. */
export default function LessonsPanel() {
  return (
    <ErrorBoundary
      fallback={
        <div className="q-panel-scroll q-error-banner">
          Lessons panel failed to render. Love chat is unaffected.
        </div>
      }
    >
      <LessonsInner />
    </ErrorBoundary>
  );
}
