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
"""Exhaustive typed error states for the Quintary model-relay layer.

Server-side mirror of ``src/quintary/utils/errors.ts``: every upstream
failure path maps onto exactly one of these codes, so the client can keep
its typed fallback chain identical whether it talks to a provider
directly or through this relay. Standard-library only — no FastAPI/httpx
imports — so this module imports in any environment.
"""

from __future__ import annotations

QUINTARY_ERROR_CODES: tuple[str, ...] = (
    "missing_key",
    "invalid_key",
    "cors_blocked",
    "rate_limited",
    "timeout",
    "model_unavailable",
)

#: Human-readable, non-sensitive copy for each typed state.
QUINTARY_ERROR_COPY: dict[str, str] = {
    "missing_key": (
        "No API key configured for this mode. Add one in the API vault."
    ),
    "invalid_key": "The configured key was rejected or looks malformed.",
    "cors_blocked": "The endpoint could not be reached from this origin.",
    "rate_limited": "Rate limited by the provider. Backing off, then retrying.",
    "timeout": "The request timed out.",
    "model_unavailable": "No model is configured or discoverable for this mode.",
}


def mask_key(raw: str) -> str:
    """Mask any key for display/log surfaces: ``sk-…XXXX`` (last 4 only)."""
    trimmed = raw.replace("Bearer ", "").strip()
    if len(trimmed) <= 4:
        return "sk-…XXXX"
    return f"sk-…{trimmed[-4:]}"


def classify_upstream_status(status: int) -> str:
    """Map an upstream HTTP status onto the exhaustive typed set."""
    if status == 429:
        return "rate_limited"
    if status in (401, 403):
        return "invalid_key"
    if status >= 500:
        return "model_unavailable"
    if status >= 400:
        return "model_unavailable"
    return "model_unavailable"


def classify_transport_error(exc: BaseException) -> str:
    """Map a transport-level failure (DNS/connect/TLS/read) onto a code.

    Duck-typed on the exception class name and message so this helper never
    needs to import httpx (or any other HTTP library) at module load time.
    ``cors_blocked`` is the shared "endpoint could not be reached" state of
    the taxonomy — the client uses the same code for origin-level blocks.
    """
    name = type(exc).__name__.lower()
    message = str(exc).lower()
    if "timeout" in name or "timeout" in message or "timed out" in message:
        return "timeout"
    if (
        "connect" in name
        or "connection" in message
        or "dns" in message
        or "name resolution" in message
        or "unreachable" in message
        or "network" in message
        or "ssl" in name
        or "tls" in name
    ):
        return "cors_blocked"
    return "model_unavailable"
