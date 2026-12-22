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

import { describe, expect, it } from 'vitest';
import {
  LESSON_SEED,
  countTopicSlots,
  diffSeeds,
  getSeedLockState,
  hashSeed,
  requestSeedWrite,
} from '../goldberg/curriculum';

describe('curriculum seed (Gate 1 counts)', () => {
  it('ships 12 lessons', () => {
    expect(LESSON_SEED.lessons).toHaveLength(12);
    expect(LESSON_SEED.lessons.map((l) => l.index)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
  });

  it('ships exactly 97 topic slots', () => {
    expect(countTopicSlots()).toBe(97);
    expect(LESSON_SEED.topicSlotCount).toBe(97);
  });

  it('locks the seed (seedLock: true, versioned)', () => {
    expect(LESSON_SEED.seedLock).toBe(true);
    expect(LESSON_SEED.seedVersion).toBeGreaterThanOrEqual(1);
  });

  it('marks every unconfirmed sub-slot TODO_TITLE (R3 — no fabricated syllabus)', () => {
    for (const lesson of LESSON_SEED.lessons) {
      for (const slot of lesson.slots) {
        expect(slot.title).toBe('TODO_TITLE');
      }
    }
  });

  it('carries the academic + athletic context metadata', () => {
    expect(LESSON_SEED.academicTargets).toBeTruthy();
    expect(LESSON_SEED.athleticContext).toBeTruthy();
  });
});

describe('seedLock state + diff', () => {
  it('produces a stable versioned hash for the shipped seed', () => {
    const a = getSeedLockState();
    const b = getSeedLockState();
    expect(a).toEqual(b);
    expect(a.locked).toBe(true);
    expect(a.hash).toMatch(/^fnv1a-[0-9a-f]{8}$/);
    expect(hashSeed('x')).not.toBe(hashSeed('y'));
  });

  it('diffs line-level changes with added/removed markers', () => {
    const lines = diffSeeds('alpha\nbeta\ngamma', 'alpha\nBETA\ngamma');
    expect(lines.some((l) => l.kind === 'removed' && l.text === 'beta')).toBe(
      true
    );
    expect(lines.some((l) => l.kind === 'added' && l.text === 'BETA')).toBe(
      true
    );
    expect(lines.some((l) => l.kind === 'same' && l.text === 'alpha')).toBe(
      true
    );
  });

  it('blocks an unconfirmed write with a diff preview (never silent)', () => {
    const next = { ...LESSON_SEED, seedVersion: LESSON_SEED.seedVersion + 1 };
    const outcome = requestSeedWrite(next, { confirmed: false });
    expect(outcome.status).toBe('blocked');
    if (outcome.status === 'blocked') {
      expect(outcome.reason).toBe('seedlock');
      expect(outcome.diff.lines.length).toBeGreaterThan(0);
      expect(outcome.diff.toVersion).toBe(LESSON_SEED.seedVersion + 1);
    }
  });

  it('applies only after explicit confirmation', () => {
    const next = { ...LESSON_SEED, seedVersion: LESSON_SEED.seedVersion + 1 };
    const outcome = requestSeedWrite(next, { confirmed: true });
    expect(outcome.status).toBe('applied');
    if (outcome.status === 'applied') {
      expect(outcome.seed.seedVersion).toBe(LESSON_SEED.seedVersion + 1);
      expect(outcome.diff.lines.length).toBeGreaterThan(0);
    }
  });
});
