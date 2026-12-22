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
 * Public surface of the Quintary layer.
 * Eigent core imports ONLY from this file (single mount line) — never from
 * individual Quintary modules. Deleting `src/quintary/` wholesale only
 * requires removing that one mount line; nothing else in Eigent references
 * these symbols.
 */

export { QUINTARY_COLORS, QUINTARY_PALETTE } from './branding/palette';
export {
  QUINTARY_MODULES,
  QuintaryNoop,
  getQuintaryModule,
  type QuintaryModuleDef,
  type QuintaryModuleId,
} from './manifest';
export { QuintaryRoot, QuintaryRoot as default } from './QuintaryRoot';
export {
  QUINTARY_ERROR_CODES,
  QUINTARY_ERROR_COPY,
  QuintaryError,
  isQuintaryError,
  type QuintaryErrorCode,
} from './utils/errors';
