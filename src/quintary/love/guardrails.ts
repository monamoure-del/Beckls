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
 * Two-pass guardrail harness (model-agnostic — identical on cloud or local):
 *   Pass 1 (generate) happens in engine.ts.
 *   Pass 2 (enforce) lives here: tone, seedLock compliance, memory citations,
 *   wolf-line cooldown, and boilerplate stripping.
 */

import { WOLF_LINE, isWolfCommand, type LoveSubMode } from './persona';

export interface GuardrailContext {
  /** Number of user turns this session (wolf cooldown uses >= 20). */
  userTurns: number;
  /** Whether the wolf line has already fired this session. */
  wolfFired: boolean;
  /** Direct command from the user (wolf line must never answer a command). */
  userText: string;
  subMode: LoveSubMode;
  /** Set when the raw reply attempts to modify seed content without a diff. */
  claimsSeedWrite?: boolean;
  /** Ids of vault memories the reply cites; enforced by pass 2. */
  expectedMemoryCitations?: string[];
}

export interface GuardrailResult {
  text: string;
  violations: string[];
  /** Whether pass 2 emitted the wolf line (caller updates session state). */
  emittedWolf: boolean;
}

export const WOLF_COOLDOWN_TURNS = 20;

const BOILERPLATE_PATTERNS: readonly RegExp[] = [
  /\bas an ai\b/gi,
  /\bas a language model\b/gi,
  /\bi hope this (helps|answers|is helpful)\b/gi,
  /\bgreat question[!.,]/gi,
  /\bwhat a wonderful (question|idea)\b/gi,
  /\bfeel free to (ask|tell)\b/gi,
];

/** Sycophantic openers that get trimmed, not just flagged. */
const SYCOPHANCY_TRIM: readonly RegExp[] = [
  /^(sure[!.,]?\s*)+(of course[!.,]?\s*)+/i,
  /^(absolutely[!.,]?\s*)+/i,
];

export function enforceGuardrails(
  raw: string,
  ctx: GuardrailContext
): GuardrailResult {
  const violations: string[] = [];
  let text = raw;
  let emittedWolf = false;

  // --- Tone: strip boilerplate + sycophancy -----------------------------
  for (const re of BOILERPLATE_PATTERNS) {
    if (re.test(text)) {
      violations.push(`boilerplate:${re.source.slice(0, 24)}`);
      text = text.replace(re, '');
    }
  }
  for (const re of SYCOPHANCY_TRIM) {
    if (re.test(text)) {
      violations.push('sycophancy-opener');
      text = text.replace(re, '');
    }
  }
  text = text.replace(/\n{3,}/g, '\n\n').trim();

  // --- seedLock: refuse silent seed writes ------------------------------
  if (ctx.claimsSeedWrite) {
    violations.push('seedlock-write-blocked');
    const notice =
      'seedLock is active — that change needs your confirmation with a diff first. Open Lessons to review it.';
    text = text ? `${text}\n\n${notice}` : notice;
  }

  // --- Memory citations: every expected id must appear ------------------
  for (const id of ctx.expectedMemoryCitations ?? []) {
    if (!text.includes(id)) {
      violations.push(`memory-citation-missing:${id}`);
      text = text.trimEnd() + `\n\n[mem:${id}]`;
    }
  }

  // --- Wolf line: earned, never commanded, >= 20 turn cooldown ----------
  const eligible =
    !ctx.wolfFired &&
    ctx.userTurns >= WOLF_COOLDOWN_TURNS &&
    !isWolfCommand(ctx.userText);
  if (eligible) {
    // Deterministic-but-sparse: fire on every 5th eligible turn so it feels
    // earned rather than random spam.
    if (ctx.userTurns % 5 === 0) {
      text = text ? `${text}\n\n${WOLF_LINE}` : WOLF_LINE;
      emittedWolf = true;
    }
  } else if (
    ctx.wolfFired &&
    text.toLowerCase().includes(WOLF_LINE) &&
    isWolfCommand(ctx.userText)
  ) {
    // Defensive: strip a wolf line that answers a direct command.
    text = text.replace(new RegExp(WOLF_LINE, 'gi'), '').trim();
    violations.push('wolf-command-suppressed');
  }

  return { text, violations, emittedWolf };
}
