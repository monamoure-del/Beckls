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
"""OpenAI-compatible upstream relay for the Quintary Love engine.

The client can point its API-vault base URL at this relay
(``…/v1/quintary``) when a provider does not allow browser origins
(CORS). Upstream credentials live only in server environment variables
and are never echoed, logged, or included in error payloads — display
surfaces always go through :func:`quintary.errors.mask_key`.

Requires httpx (a declared server dependency); imported only by
``quintary.router`` inside the running server process.
"""

from __future__ import annotations

import os
from typing import Any

import httpx

from quintary.errors import classify_transport_error, classify_upstream_status

DEFAULT_TIMEOUT_SECONDS = 60.0


class RelayError(Exception):
    """Typed relay failure — maps 1:1 onto the Quintary error taxonomy."""

    def __init__(self, code: str, message: str, status: int) -> None:
        super().__init__(message)
        self.code = code
        self.status = status


def upstream_settings() -> tuple[str | None, str | None]:
    """Read upstream endpoint + key from the environment (never logged)."""
    base = os.environ.get("QUINTARY_UPSTREAM_BASE_URL", "").strip() or None
    key = os.environ.get("QUINTARY_UPSTREAM_API_KEY", "").strip() or None
    return base, key


async def relay_chat_completions(payload: dict[str, Any]) -> dict[str, Any]:
    """Forward an OpenAI-shaped chat payload to the configured upstream.

    Raises :class:`RelayError` with an exhaustive typed code on any
    failure. The API key is attached here and never travels back out.
    """
    base, key = upstream_settings()
    if not base or not key:
        raise RelayError(
            "missing_key",
            "Server upstream is not configured "
            "(set QUINTARY_UPSTREAM_BASE_URL + QUINTARY_UPSTREAM_API_KEY).",
            503,
        )

    url = f"{base.rstrip('/')}/chat/completions"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {key}",
    }

    try:
        async with httpx.AsyncClient(timeout=DEFAULT_TIMEOUT_SECONDS) as client:
            resp = await client.post(url, json=payload, headers=headers)
    except httpx.TimeoutException as exc:
        raise RelayError("timeout", "Upstream request timed out.", 504) from exc
    except httpx.HTTPError as exc:
        code = classify_transport_error(exc)
        raise RelayError(
            code,
            "Upstream endpoint could not be reached.",
            502,
        ) from exc

    if resp.status_code == 429:
        raise RelayError(
            "rate_limited", "Upstream rate limited the request.", 429
        )
    if resp.status_code in (401, 403):
        raise RelayError(
            "invalid_key",
            "Upstream rejected the configured key.",
            502,
        )
    if resp.status_code >= 400:
        raise RelayError(
            "model_unavailable",
            f"Upstream returned {resp.status_code}.",
            502,
        )

    data = resp.json()
    if not isinstance(data, dict):
        raise RelayError(
            "model_unavailable", "Upstream returned a non-object body.", 502
        )
    return data
