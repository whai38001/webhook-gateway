from __future__ import annotations

from typing import Optional, Tuple

from flask import Blueprint, jsonify, request
from sqlalchemy.orm import Session
from werkzeug.security import generate_password_hash

from ..database import SessionLocal
from ..models import User
from ..rbac import require_permissions


users_bp = Blueprint("users", __name__, url_prefix="/api/users")


ALLOWED_ROLES = {"admin", "operator", "member", "viewer"}


def _current_context() -> Tuple[Optional[User], Optional[int]]:
    current_user: Optional[User] = getattr(request, "user", None)
    tenant = getattr(request, "tenant", None)
    tenant_id: Optional[int] = tenant.id if tenant else None
    return current_user, tenant_id


@users_bp.get("")
@require_permissions("users:manage")
def list_users():
    db: Session = SessionLocal()
    try:
        _, tenant_id = _current_context()
        rows = db.query(User).filter(User.tenant_id == tenant_id).order_by(User.id.asc()).all()
        return jsonify([
            {
                "id": u.id,
                "email": u.email,
                "role": u.role,
                "created_at": u.created_at.isoformat(),
            }
            for u in rows
        ])
    finally:
        db.close()


@users_bp.post("")
@require_permissions("users:manage")
def create_user():
    db: Session = SessionLocal()
    try:
        _, tenant_id = _current_context()
        data = request.get_json(silent=True) or {}
        email = (data.get("email") or "").strip().lower()
        password = (data.get("password") or "").strip()
        role = (data.get("role") or "member").strip()
        if not email or not password:
            return jsonify({"error": "email and password required"}), 400
        if role not in ALLOWED_ROLES:
            return jsonify({"error": "invalid role"}), 400
        exists = db.query(User).filter(User.email == email).first()
        if exists:
            return jsonify({"error": "email already exists"}), 400
        user = User(
            tenant_id=tenant_id,
            email=email,
            password_hash=generate_password_hash(password),
            role=role,
        )
        db.add(user)
        db.commit()
        return jsonify({"id": user.id}), 201
    finally:
        db.close()


@users_bp.put("/<int:user_id>")
@require_permissions("users:manage")
def update_user(user_id: int):
    db: Session = SessionLocal()
    try:
        _, tenant_id = _current_context()
        user = db.get(User, user_id)
        if not user or user.tenant_id != tenant_id:
            return jsonify({"error": "Not found"}), 404
        data = request.get_json(silent=True) or {}
        # Update role
        if "role" in data:
            role = (data.get("role") or "").strip()
            if role not in ALLOWED_ROLES:
                return jsonify({"error": "invalid role"}), 400
            user.role = role
        # Reset password
        if "password" in data and (data.get("password") or "").strip():
            user.password_hash = generate_password_hash((data.get("password") or "").strip())
        # Update email (optional)
        if "email" in data and (data.get("email") or "").strip():
            email = (data.get("email") or "").strip().lower()
            exists = db.query(User).filter(User.email == email, User.id != user.id).first()
            if exists:
                return jsonify({"error": "email already exists"}), 400
            user.email = email
        db.add(user)
        db.commit()
        return jsonify({"ok": True})
    finally:
        db.close()


@users_bp.delete("/<int:user_id>")
@require_permissions("users:manage")
def delete_user(user_id: int):
    db: Session = SessionLocal()
    try:
        current_user, tenant_id = _current_context()
        user = db.get(User, user_id)
        if not user or user.tenant_id != tenant_id:
            return jsonify({"error": "Not found"}), 404
        if current_user and user.id == current_user.id:
            return jsonify({"error": "cannot delete yourself"}), 400
        db.delete(user)
        db.commit()
        return jsonify({"ok": True})
    finally:
        db.close()
