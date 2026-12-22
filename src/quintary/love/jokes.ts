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
 * Rotatable joke pool (minimum 12 entries) with anti-repeat tracking per
 * session. Rotates in order with a session-scoped used-set; refills when the
 * pool is exhausted so no joke repeats inside one session before all others
 * have been used.
 */

export interface JokeEntry {
  id: string;
  text: string;
}

export const JOKE_POOL: readonly JokeEntry[] = [
  {
    id: 'j01',
    text: "I told my mitochondria a joke. It said it was powerless — but then it ATP'd the room with laughter.",
  },
  {
    id: 'j02',
    text: 'Why did the gradient descent cross the road? It thought the minimum was on the other side. It was downhill from there.',
  },
  {
    id: 'j03',
    text: 'A neutron walks into a bar and asks the price. "For you, no charge," says the bartender. The neutron tips in neutrinos — massless, but the thought counts.',
  },
  {
    id: 'j04',
    text: "My doctor said I have a deficiency. Specifically: a deficiency of people telling me I'm right. Prescription: daily doses of reality. Side effects may include growth.",
  },
  {
    id: 'j05',
    text: 'I tried to write a joke about the renormalization group, but it only made sense at every scale.',
  },
  {
    id: 'j06',
    text: "Parallel lines have so much in common. It's a shame they'll never meet. Unlike my splits and my hamstrings — they meet far too often.",
  },
  {
    id: 'j07',
    text: "Why don't skeletons fight each other? They don't have the guts. I, however, do — mostly lactate.",
  },
  {
    id: 'j08',
    text: 'I asked the periodic table for advice. It said: "Be Na, Cl, and yourself."',
  },
  {
    id: 'j09',
    text: 'My training plan and my sleep schedule agreed to see other people. I\'m told this is "periodization."',
  },
  {
    id: 'j10',
    text: 'A photon checks into a hotel. "Luggage?" asks the clerk. "I\'m travelling light."',
  },
  {
    id: 'j11',
    text: "I have a joke about time travel, but you didn't like it the first time.",
  },
  {
    id: 'j12',
    text: 'My legs filed a complaint about my marathon goals. I told them to take it up with my glutes. The glutes escalated it to the IT band. The IT band is, as always, tight-lipped.',
  },
  {
    id: 'j13',
    text: "Why did the physiotherologist cross the road? To meet the patient's functional goals on the other side — and to bill for the gait analysis.",
  },
  {
    id: 'j14',
    text: 'I asked entropy for direction. It said things would get clearer — then immediately got worse. Accurate, but rude.',
  },
] as const;

export class JokeRotator {
  private queue: JokeEntry[];
  private used = new Set<string>();

  constructor(private pool: readonly JokeEntry[] = JOKE_POOL) {
    this.queue = this.shuffle([...pool]);
  }

  private shuffle(items: JokeEntry[]): JokeEntry[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /** Next unused joke; reshuffles once the pool is exhausted. */
  next(): JokeEntry {
    if (this.queue.length === 0) {
      this.used.clear();
      this.queue = this.shuffle([...this.pool]);
    }
    const joke = this.queue.pop();
    if (!joke) {
      // Pool is empty (degenerate config) — fall back to first entry.
      return this.pool[0];
    }
    this.used.add(joke.id);
    return joke;
  }

  /** Jokes already served this session (for tests/UI). */
  servedIds(): string[] {
    return [...this.used];
  }
}
