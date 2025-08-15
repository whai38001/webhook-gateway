from __future__ import annotations

import time
import jwt
from flask import Blueprint, jsonify
from sqlalchemy.orm import Session

from ..config import settings
from ..database import SessionLocal
from ..models import Tenant, User


demo_bp = Blueprint("demo", __name__, url_prefix="/api/demo")


@demo_bp.get("/bootstrap")
def bootstrap():
    if not settings.enable_demo:
        return jsonify({"error": "demo disabled"}), 404
    db: Session = SessionLocal()
    try:
        tenant = db.query(Tenant).first()
        user = db.query(User).order_by(User.id.asc()).first()
        if not tenant or not user:
            return jsonify({"error": "no tenant/user"}), 500
        now = int(time.time())
        payload = {
            "sub": str(user.id),
            "tenant_id": tenant.id,
            "role": user.role,
            "iat": now,
            "exp": now + 8 * 3600,
        }
        token = jwt.encode(payload, settings.jwt_secret, algorithm="HS256")
        return jsonify({"api_key": tenant.api_key, "access_token": token})
    finally:
        db.close()
