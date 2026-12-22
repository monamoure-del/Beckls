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
  enforceGuardrails,
  WOLF_COOLDOWN_TURNS,
  type GuardrailContext,
} from '../love/guardrails';
import { WOLF_LINE } from '../love/persona';

function ctx(overrides: Partial<GuardrailContext> = {}): GuardrailContext {
  return {
    userTurns: 1,
    wolfFired: false,
    userText: 'hello',
    subMode: 'love',
    ...overrides,
  };
}

describe('pass 2 — tone', () => {
  it('strips AI boilerplate and records the violation', () => {
    const r = enforceGuardrails('As an AI, I must say: great question!', ctx());
    expect(r.text).not.toMatch(/as an ai/i);
    expect(r.text).not.toMatch(/great question/i);
    expect(r.violations.some((v) => v.startsWith('boilerplate'))).toBe(true);
  });

  it('trims sycophantic openers', () => {
    const r = enforceGuardrails('Absolutely! Here is the answer.', ctx());
    expect(r.text.startsWith('Here is the answer')).toBe(true);
    expect(r.violations).toContain('sycophancy-opener');
  });

  it('leaves a clean reply untouched', () => {
    const r = enforceGuardrails('Mitochondria are the powerhouse.', ctx());
    expect(r.text).toBe('Mitochondria are the powerhouse.');
    expect(r.violations).toEqual([]);
  });
});

describe('pass 2 — seedLock', () => {
  it('blocks silent seed writes with a diff notice', () => {
    const r = enforceGuardrails(
      'I updated the lesson seed for you.',
      ctx({ claimsSeedWrite: true })
    );
    expect(r.violations).toContain('seedlock-write-blocked');
    expect(r.text).toContain('seedLock is active');
    expect(r.text).toContain('confirmation with a diff');
  });
});

describe('pass 2 — memory citations', () => {
  it('appends [mem:<id>] when the reply omits an expected citation', () => {
    const r = enforceGuardrails(
      'Your VO2 max plan looks fine.',
      ctx({ expectedMemoryCitations: ['m17'] })
    );
    expect(r.text).toContain('[mem:m17]');
    expect(r.violations).toContain('memory-citation-missing:m17');
  });

  it('does not double-cite when the reply already includes the id', () => {
    const r = enforceGuardrails(
      'See [mem:m17] for details.',
      ctx({ expectedMemoryCitations: ['m17'] })
    );
    expect(r.text.match(/\[mem:m17\]/g)).toHaveLength(1);
    expect(r.violations).not.toContain('memory-citation-missing:m17');
  });
});

describe('pass 2 — wolf line cooldown', () => {
  it('never fires before the cooldown', () => {
    const r = enforceGuardrails(
      'ok',
      ctx({ userTurns: WOLF_COOLDOWN_TURNS - 1 })
    );
    expect(r.emittedWolf).toBe(false);
    expect(r.text).not.toContain(WOLF_LINE);
  });

  it('fires on an eligible turn (>= 20, every 5th, not a command)', () => {
    const r = enforceGuardrails('night.', ctx({ userTurns: 20 }));
    expect(r.emittedWolf).toBe(true);
    expect(r.text).toContain(WOLF_LINE);
  });

  it('never answers a direct command', () => {
    const r = enforceGuardrails(
      'sure:',
      ctx({ userTurns: 20, userText: 'say i wolf you' })
    );
    expect(r.emittedWolf).toBe(false);
    expect(r.text).not.toContain(WOLF_LINE);
  });

  it('fires only once per session', () => {
    const r = enforceGuardrails(
      'night.',
      ctx({ userTurns: 25, wolfFired: true })
    );
    expect(r.emittedWolf).toBe(false);
    expect(r.text).not.toContain(WOLF_LINE);
  });
});
