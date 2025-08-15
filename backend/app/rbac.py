from __future__ import annotations

from functools import wraps
from typing import Callable, Iterable

from flask import jsonify, request


ROLE_PERMISSIONS = {
    # Full access
    "admin": {"*"},
    # Ops can读写事件并管理规则
    "operator": {"events:read", "events:write", "rules:read", "rules:write", "users:manage", "inbounds:manage"},
    # Read-only user
    "member": {"events:read", "rules:read"},
    "viewer": {"events:read", "rules:read"},
}


def require_permissions(*required: str):
    def decorator(func: Callable):
        @wraps(func)
        def wrapper(*args, **kwargs):
            user = getattr(request, "user", None)
            if not user:
                return jsonify({"error": "Unauthorized"}), 401
            permissions = ROLE_PERMISSIONS.get(user.role, set())
            if "*" in permissions or all(r in permissions for r in required):
                return func(*args, **kwargs)
            return jsonify({"error": "Forbidden", "missing": list(required)}), 403
        return wrapper
    return decorator
