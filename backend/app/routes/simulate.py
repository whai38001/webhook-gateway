from __future__ import annotations

import base64
import json
import os
import time
from datetime import datetime, timezone
from typing import List

from flask import Blueprint, jsonify, request
import requests
from sqlalchemy.orm import Session

from ..database import SessionLocal
from ..models import Tenant
from ..config import settings

simulate_bp = Blueprint("simulate", __name__, url_prefix="/api/simulate")


@simulate_bp.post("/events")
def simulate_events():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401

        body = request.get_json(silent=True) or {}
        count = int(body.get("count", 20))
        event_type = body.get("type", "deploy.succeeded")
        url = body.get("url", "http://127.0.0.1:8000/api/webhooks/ingest")

        # Compose minimal payload
        created = 0
        for i in range(count):
            payload = {"type": event_type, "i": i, "ts": int(time.time())}
            data = json.dumps(payload)
            msg_id = f"sim-{int(time.time()*1000)}-{i}"
            ts = int(datetime.now(tz=timezone.utc).timestamp())
            to_sign = f"{msg_id}.{ts}.{data}".encode()
            key = tenant.webhook_secret
            if key.startswith("whsec_"):
                key = key[len("whsec_"):]
            secret = base64.b64decode(key)
            import hmac, hashlib
            sig = hmac.new(secret, to_sign, hashlib.sha256).digest()
            import base64 as b64
            header_sig = "v1," + b64.b64encode(sig).decode()

            headers = {
                "Content-Type": "application/json",
                "webhook-id": msg_id,
                "webhook-timestamp": str(ts),
                "webhook-signature": header_sig,
                "X-API-Key": tenant.api_key,
            }
            try:
                requests.post(url, data=data, headers=headers, timeout=3)
                created += 1
            except Exception:
                pass
        return jsonify({"created": created})
    finally:
        db.close()
