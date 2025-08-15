from __future__ import annotations

import datetime as dt
from typing import Optional
import secrets
from urllib.parse import quote
from redis import Redis

import jwt
from flask import Blueprint, jsonify, request
from sqlalchemy.orm import Session
from werkzeug.security import check_password_hash, generate_password_hash

from ..config import settings
from ..database import SessionLocal
from ..models import Tenant, User


auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def _get_redis() -> Redis:
    from ..config import settings as _settings
    return Redis.from_url(_settings.redis_url, decode_responses=True)


def _random_code(length: int = 5) -> str:
    import string, random
    alphabet = string.ascii_uppercase + string.digits
    return "".join(random.choice(alphabet) for _ in range(length))


@auth_bp.route("/captcha", methods=["GET"])
def get_captcha():
    """Return a simple SVG captcha as data URL along with an id."""
    code = _random_code(5)
    cid = secrets.token_urlsafe(16)
    # Store lowercase for case-insensitive comparison, 5 minutes TTL
    r = _get_redis()
    r.setex(f"captcha:{cid}", 300, code.lower())
    # Build a simple SVG with noise lines
    width, height = 140, 44
    # Random transform to add distortion
    import random
    lines = []
    for _ in range(6):
        x1 = random.randint(0, width)
        y1 = random.randint(0, height)
        x2 = random.randint(0, width)
        y2 = random.randint(0, height)
        color = random.choice(["#ccc", "#ddd", "#eee"])
        lines.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="1" />')
    text_x = 16
    chars = []
    for i, ch in enumerate(code):
        rotate = random.randint(-18, 18)
        y = random.randint(26, 36)
        fill = random.choice(["#111", "#333", "#555"])
        chars.append(f'<text x="{text_x + i*22}" y="{y}" fill="{fill}" font-size="24" font-family="monospace" transform="rotate({rotate} {text_x + i*22},{y})">{ch}</text>')
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}">'
        f'<rect width="100%" height="100%" fill="#f7f7f7"/>'
        + "".join(lines) + "".join(chars) + "</svg>"
    )
    data_url = f"data:image/svg+xml;utf8,{quote(svg)}"
    return jsonify({"id": cid, "image": data_url})


@auth_bp.route("/token", methods=["POST"])
def issue_token():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    captcha_id = (data.get("captcha_id") or "").strip()
    captcha_code = (data.get("captcha_code") or "").strip()
    if not email or not password:
        return jsonify({"error": "email and password required"}), 400
    # Verify captcha
    if not captcha_id or not captcha_code:
        return jsonify({"error": "captcha required"}), 400
    try:
        r = _get_redis()
        key = f"captcha:{captcha_id}"
        expected = r.get(key)
        if not expected or expected != (captcha_code or "").lower():
            return jsonify({"error": "invalid captcha"}), 400
        try:
            r.delete(key)
        except Exception:
            pass
    except Exception:
        # If redis unavailable, treat as failure to be safe
        return jsonify({"error": "captcha service unavailable"}), 503

    db: Session = SessionLocal()
    try:
        user: Optional[User] = db.query(User).filter(User.email == email).first()
        if not user or not user.password_hash or not check_password_hash(user.password_hash, password):
            return jsonify({"error": "invalid credentials"}), 401
        tenant = db.get(Tenant, user.tenant_id)
        if not tenant:
            return jsonify({"error": "tenant not found"}), 404

        now = dt.datetime.utcnow()
        payload = {
            "sub": str(user.id),
            "tenant_id": tenant.id,
            "role": user.role,
            "iat": int(now.timestamp()),
            "exp": int((now + dt.timedelta(hours=8)).timestamp()),
        }
        token = jwt.encode(payload, settings.jwt_secret, algorithm="HS256")
        return jsonify({"access_token": token, "token_type": "bearer"})
    finally:
        db.close()


@auth_bp.route("/me", methods=["GET"])
def me():
    from flask import request
    user = getattr(request, "user", None)
    tenant = getattr(request, "tenant", None)
    if not user or not tenant:
        return jsonify({"error": "Unauthorized"}), 401
    return jsonify({"id": user.id, "email": user.email, "role": user.role, "tenant_id": tenant.id})


@auth_bp.route("/info", methods=["GET"])
def tenant_info():
    from flask import request
    user = getattr(request, "user", None)
    tenant = getattr(request, "tenant", None)
    if not user or not tenant:
        return jsonify({"error": "Unauthorized"}), 401
    # Only admin/operator can view sensitive info
    if user.role not in ("admin", "operator"):
        return jsonify({"error": "Forbidden"}), 403
    def mask_secret(ws: str) -> str:
        if not ws:
            return ""
        if len(ws) <= 10:
            return ws[:3] + "***"
        return ws[:6] + "***" + ws[-4:]
    return jsonify({
        "id": tenant.id,
        "name": tenant.name,
        "api_key": tenant.api_key,
        "webhook_secret_masked": mask_secret(tenant.webhook_secret),
    })
