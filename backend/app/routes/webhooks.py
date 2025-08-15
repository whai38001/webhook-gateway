from __future__ import annotations

import json
from datetime import datetime, timezone
import base64
import hmac
import hashlib
import time as _time

from flask import Blueprint, request, jsonify
from sqlalchemy.orm import Session

from standardwebhooks.webhooks import Webhook, WebhookVerificationError

from ..database import SessionLocal
from ..config import settings
from ..models import WebhookEvent, WebhookRule, InboundEndpoint
from ..tasks import process_event_task
from ..rbac import require_permissions

webhooks_bp = Blueprint("webhooks", __name__, url_prefix="/api/webhooks")


@webhooks_bp.route("/ingest", methods=["POST"])
def ingest_webhook():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401

        raw_data = request.get_data(as_text=True)
        headers_lower = {k.lower(): v for k, v in request.headers.items()}

        parsed = None
        if settings.allow_unsigned_webhooks:
            # Try verifying first; if fails, fall back to trusting body as JSON
            try:
                parsed = Webhook(tenant.webhook_secret).verify(raw_data, headers_lower)
            except Exception:
                try:
                    parsed = json.loads(raw_data or '{}')
                except Exception:
                    return jsonify({"error": "Invalid JSON body"}), 400
        else:
            verifier = Webhook(tenant.webhook_secret)
            try:
                parsed = verifier.verify(raw_data, headers_lower)
            except WebhookVerificationError as exc:
                return jsonify({"error": str(exc)}), 400

        # rules evaluation (simple by event_type)
        rules = db.query(WebhookRule).filter(
            WebhookRule.tenant_id == tenant.id, WebhookRule.enabled == True
        ).order_by(WebhookRule.position).all()
        action = "process"
        for r in rules:
            if r.match_event_type == "*" or r.match_event_type == parsed.get("type"):
                action = r.action
                break

        # Fill identifiers with sensible fallbacks in test mode and for broader compatibility
        import time
        event_id = headers_lower.get("webhook-id") or str(
            parsed.get("event_id") or parsed.get("id") or parsed.get("message_id") or ""
        )
        if not event_id and settings.auto_generate_event_id:
            event_id = f"auto_{int(time.time()*1000)}"
        event_type = (
            parsed.get("type")
            or parsed.get("event_type")
            or parsed.get("event")
            or settings.default_event_type
        )

        # Ensure additive columns exist (source_inbound_code, source_ip)
        try:
            from sqlalchemy import text as _text
            db.execute(_text("ALTER TABLE webhook_events ADD COLUMN IF NOT EXISTS source_inbound_code varchar(64)"))
            db.execute(_text("ALTER TABLE webhook_events ADD COLUMN IF NOT EXISTS source_ip varchar(64)"))
            db.commit()
        except Exception:
            db.rollback()

        # Optional source metadata propagated by forward endpoints
        source_code = headers_lower.get("x-source-inbound-code") or headers_lower.get("x-forward-code") or request.args.get("src")
        source_ip = headers_lower.get("x-source-ip") or request.args.get("ip") or (request.remote_addr or None)

        event = WebhookEvent(
            tenant_id=tenant.id,
            event_id=event_id,
            event_type=event_type,
            payload=parsed,
            received_at=datetime.now(tz=timezone.utc),
            processing_status="queued" if action == "process" else ("stored" if action == "store_only" else "ignored"),
            source_inbound_code=source_code,
            source_ip=source_ip,
        )
        db.add(event)
        db.commit()

        if action == "process":
            process_event_task.delay(event.id)
        return jsonify({"status": "queued", "event_id": event.id})
    finally:
        db.close()


@webhooks_bp.post("/forward")
def forward_unsigned_webhook():
    """Accept an unsigned webhook and forward it to the strict ingest endpoint with a proper signature.

    Auth: requires X-API-Key (tenant API key) or Bearer token per global middleware.
    """
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401

        raw_data = request.get_data(as_text=True)

        # Prepare signature
        msg_id = f"fwd_{int(_time.time()*1000)}"
        ts = str(int(_time.time()))
        key_b64 = tenant.webhook_secret
        if key_b64.startswith("whsec_"):
            key_b64 = key_b64[len("whsec_"):]
        secret = base64.b64decode(key_b64)
        to_sign = f"{msg_id}.{ts}.{raw_data}".encode()
        signature = base64.b64encode(hmac.new(secret, to_sign, hashlib.sha256).digest()).decode()

        # Internal forward to strict endpoint
        import requests as _requests
        headers = {
            "Content-Type": "application/json",
            "X-API-Key": tenant.api_key,
            "webhook-id": msg_id,
            "webhook-timestamp": ts,
            "webhook-signature": f"v1,{signature}",
            "X-Source-Inbound-Code": code if 'code' in locals() else None,
            "X-Source-IP": request.headers.get("X-Forwarded-For", request.remote_addr or ""),
        }
        # remove Nones
        headers = {k: v for k, v in headers.items() if v is not None}
        q = ""
        if 'code' in locals() and code:
            from urllib.parse import urlencode
            q = "?" + urlencode({"src": code, "ip": request.headers.get("X-Forwarded-For", request.remote_addr or "")})
        resp = _requests.post(f"http://127.0.0.1:8000/api/webhooks/ingest{q}", data=raw_data, headers=headers, timeout=5)
        try:
            j = resp.json()
            ev_id = int(j.get("event_id", 0)) if isinstance(j, dict) else 0
            if ev_id:
                try:
                    from sqlalchemy import update as _update
                    db.execute(_update(WebhookEvent).where(WebhookEvent.id == ev_id).values(
                        source_inbound_code=headers.get("X-Source-Inbound-Code") or request.args.get("src"),
                        source_ip=headers.get("X-Source-IP") or request.args.get("ip"),
                    ))
                    db.commit()
                except Exception:
                    db.rollback()
        except Exception:
            pass
        return jsonify(resp.json()), resp.status_code
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": str(exc)}), 500
    finally:
        db.close()


@webhooks_bp.post("/forward/<string:code>")
def forward_unsigned_webhook_with_code(code: str):
    """Same as /forward, but enforces a per-endpoint token via header X-Forward-Token.

    Configure different platforms to different codes (e.g. A, B),
    and generate per-code token to restrict usage.
    """
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401

        endpoint: InboundEndpoint | None = (
            db.query(InboundEndpoint)
            .filter(InboundEndpoint.tenant_id == tenant.id, InboundEndpoint.code == code, InboundEndpoint.enabled == True)
            .first()
        )
        if not endpoint:
            return jsonify({"error": "Unknown endpoint code"}), 404

        token_hdr = request.headers.get("X-Forward-Token") or request.headers.get("x-forward-token")
        if not token_hdr or token_hdr.strip() != endpoint.token:
            return jsonify({"error": "Invalid forward token"}), 403
        # IP whitelist (optional)
        if endpoint.ip_whitelist:
            remote_ip = request.headers.get("X-Forwarded-For", request.remote_addr or "").split(",")[0].strip()
            allowed = {ip.strip() for ip in endpoint.ip_whitelist.split(",") if ip.strip()}
            if remote_ip not in allowed:
                return jsonify({"error": "IP not allowed"}), 403

        raw_data = request.get_data(as_text=True)

        # Prepare signature
        msg_id = f"fwd_{code}_{int(_time.time()*1000)}"
        ts = str(int(_time.time()))
        key_b64 = tenant.webhook_secret
        if key_b64.startswith("whsec_"):
            key_b64 = key_b64[len("whsec_"):]
        secret = base64.b64decode(key_b64)
        to_sign = f"{msg_id}.{ts}.{raw_data}".encode()
        signature = base64.b64encode(hmac.new(secret, to_sign, hashlib.sha256).digest()).decode()

        # Internal forward to strict endpoint
        import requests as _requests
        headers = {
            "Content-Type": "application/json",
            "X-API-Key": tenant.api_key,
            "webhook-id": msg_id,
            "webhook-timestamp": ts,
            "webhook-signature": f"v1,{signature}",
            "X-Source-Inbound-Code": code,
            "X-Source-IP": request.headers.get("X-Forwarded-For", request.remote_addr or ""),
        }
        from urllib.parse import urlencode
        q = "?" + urlencode({"src": code, "ip": request.headers.get("X-Forwarded-For", request.remote_addr or "")})
        resp = _requests.post(f"http://127.0.0.1:8000/api/webhooks/ingest{q}", data=raw_data, headers=headers, timeout=5)
        try:
            j = resp.json()
            ev_id = int(j.get("event_id", 0)) if isinstance(j, dict) else 0
            if ev_id:
                try:
                    from sqlalchemy import update as _update
                    db.execute(_update(WebhookEvent).where(WebhookEvent.id == ev_id).values(
                        source_inbound_code=code,
                        source_ip=request.headers.get("X-Forwarded-For", request.remote_addr or ""),
                    ))
                    db.commit()
                except Exception:
                    db.rollback()
        except Exception:
            pass
        return jsonify(resp.json()), resp.status_code
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": str(exc)}), 500
    finally:
        db.close()
