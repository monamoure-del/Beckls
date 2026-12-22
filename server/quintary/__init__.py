# ========= Copyright 2025-2026 @ Eigent.ai All Rights Reserved. =========
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
# ========= Copyright 2025-2026 @ Eigent.ai All Rights Reserved. =========
"""Quintary server-side package (spec §8 integration seam).

Everything under ``server/quintary/`` is Quintary-owned and is mounted
from exactly one seam in ``server/main.py``. Removing that mount line
plus this directory detaches the sub-system from Eigent entirely.

Only pure helpers (``quintary.errors``) are re-exported here so the
package imports without FastAPI or httpx installed. ``quintary.relay``
and ``quintary.router`` are imported solely by the running server.
"""

from quintary.errors import (
    QUINTARY_ERROR_CODES,
    QUINTARY_ERROR_COPY,
    classify_transport_error,
    classify_upstream_status,
    mask_key,
)

__all__ = [
    "QUINTARY_ERROR_CODES",
    "QUINTARY_ERROR_COPY",
    "classify_transport_error",
    "classify_upstream_status",
    "mask_key",
]
