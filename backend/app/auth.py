from __future__ import annotations

from functools import wraps
from typing import Callable, Optional

from flask import request, jsonify
from sqlalchemy.orm import Session

from .models import Tenant


def require_api_key(get_db_session: Callable[[], Session]):
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            api_key = request.headers.get("X-API-Key")
            if not api_key:
                return jsonify({"error": "Missing X-API-Key header"}), 401
            db: Session = get_db_session()
            try:
                tenant: Optional[Tenant] = db.query(Tenant).filter(Tenant.api_key == api_key).first()
                if not tenant:
                    return jsonify({"error": "Invalid API key"}), 403
                request.tenant = tenant  # type: ignore[attr-defined]
                return func(*args, **kwargs)
            finally:
                db.close()
        return wrapper
    return decorator
