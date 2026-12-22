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
"""Quintary FastAPI router — mounted once from ``server/main.py``.

Routes (all under the server's ``/v1`` prefix):
  GET  /v1/quintary/health                 liveness + upstream-config flag
  GET  /v1/quintary/marketplace/registry   plugin registry (empty until a
                                           live source exists — R3: the
                                           client ships a bundled offline
                                           catalog and never invents data)
  POST /v1/quintary/chat/completions       OpenAI-compatible relay
"""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from quintary.errors import QUINTARY_ERROR_COPY
from quintary.relay import RelayError, relay_chat_completions, upstream_settings

router = APIRouter(prefix="/quintary", tags=["quintary"])


class ChatCompletionsRequest(BaseModel):
    model: str
    messages: list[dict] = Field(min_length=1)
    max_tokens: int | None = None
    mode: str | None = None  # fast | deep | obsessed (informational)


@router.get("/health")
def health() -> dict:
    base, key = upstream_settings()
    return {
        "status": "ok",
        "upstream_configured": bool(base and key),
        # Masked — never the raw value (R4).
        "upstream_key_hint": "set" if key else "unset",
    }


@router.get("/marketplace/registry")
def marketplace_registry() -> dict:
    """Live registry stub — empty list until a real source lands (R3)."""
    return {"plugins": [], "source": "server-stub"}


@router.post("/chat/completions")
async def chat_completions(body: ChatCompletionsRequest) -> JSONResponse | dict:
    payload: dict = {"model": body.model, "messages": body.messages}
    if body.max_tokens is not None:
        payload["max_tokens"] = body.max_tokens
    try:
        data = await relay_chat_completions(payload)
    except RelayError as exc:
        return JSONResponse(
            status_code=exc.status,
            content={
                "error": {
                    "code": exc.code,
                    "message": QUINTARY_ERROR_COPY.get(exc.code, str(exc)),
                }
            },
        )
    return data
