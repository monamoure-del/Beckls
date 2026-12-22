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
import { JOKE_POOL, JokeRotator } from '../love/jokes';

describe('joke rotator (anti-repeat per session)', () => {
  it('never repeats a joke until the pool is exhausted', () => {
    const rotator = new JokeRotator();
    const seen = new Set<string>();
    for (let i = 0; i < JOKE_POOL.length; i++) {
      const joke = rotator.next();
      expect(seen.has(joke.id)).toBe(false);
      seen.add(joke.id);
      expect(joke.text.length).toBeGreaterThan(0);
    }
    expect(seen.size).toBe(JOKE_POOL.length);
  });

  it('refills with a fresh shuffle after exhaustion', () => {
    const rotator = new JokeRotator();
    const firstPass = Array.from(
      { length: JOKE_POOL.length },
      () => rotator.next().id
    );
    const secondPass = Array.from(
      { length: JOKE_POOL.length },
      () => rotator.next().id
    );
    expect(new Set(secondPass).size).toBe(JOKE_POOL.length);
    // Second pass is a new ordering (not the same sequence repeated).
    expect(secondPass.join('|')).not.toBe(firstPass.join('|'));
  });

  it('ships a non-empty pool with unique ids', () => {
    expect(JOKE_POOL.length).toBeGreaterThanOrEqual(8);
    expect(new Set(JOKE_POOL.map((j) => j.id)).size).toBe(JOKE_POOL.length);
  });
});
