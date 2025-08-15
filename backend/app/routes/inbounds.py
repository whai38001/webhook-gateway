from __future__ import annotations

import secrets
from flask import Blueprint, jsonify, request
from sqlalchemy.orm import Session

from ..database import SessionLocal
from ..models import InboundEndpoint
from ..rbac import require_permissions


inbounds_bp = Blueprint("inbounds", __name__, url_prefix="/api/inbounds")


@inbounds_bp.get("")
@require_permissions("inbounds:manage")
def list_inbounds():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        rows = (
            db.query(InboundEndpoint)
            .filter(InboundEndpoint.tenant_id == tenant.id)
            .order_by(InboundEndpoint.code.asc())
            .all()
        )
        return jsonify([
            {"id": r.id, "code": r.code, "token": r.token, "enabled": r.enabled, "description": r.description, "ip_whitelist": r.ip_whitelist}
            for r in rows
        ])
    finally:
        db.close()


@inbounds_bp.post("")
@require_permissions("inbounds:manage")
def create_inbound():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        data = request.get_json(silent=True) or {}
        code = (data.get("code") or "").strip()
        description = (data.get("description") or "").strip() or None
        if not code:
            return jsonify({"error": "code required"}), 400
        exists = (
            db.query(InboundEndpoint)
            .filter(InboundEndpoint.tenant_id == tenant.id, InboundEndpoint.code == code)
            .first()
        )
        if exists:
            return jsonify({"error": "code already exists"}), 400
        token = secrets.token_hex(16)
        row = InboundEndpoint(tenant_id=tenant.id, code=code, token=token, description=description, enabled=True)
        db.add(row); db.commit()
        return jsonify({"id": row.id, "token": row.token}), 201
    finally:
        db.close()


@inbounds_bp.post("/<int:inbound_id>/rotate")
@require_permissions("inbounds:manage")
def rotate_inbound(inbound_id: int):
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        row = db.get(InboundEndpoint, inbound_id)
        if not row or row.tenant_id != tenant.id:
            return jsonify({"error": "Not found"}), 404
        row.token = secrets.token_hex(16)
        db.add(row); db.commit()
        return jsonify({"id": row.id, "token": row.token})
    finally:
        db.close()


@inbounds_bp.put("/<int:inbound_id>")
@require_permissions("inbounds:manage")
def update_inbound(inbound_id: int):
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        row = db.get(InboundEndpoint, inbound_id)
        if not row or row.tenant_id != tenant.id:
            return jsonify({"error": "Not found"}), 404
        data = request.get_json(silent=True) or {}
        if "description" in data:
            row.description = (data.get("description") or "").strip() or None
        if "enabled" in data:
            row.enabled = bool(data.get("enabled"))
        if "ip_whitelist" in data:
            row.ip_whitelist = (data.get("ip_whitelist") or "").strip() or None
        db.add(row); db.commit()
        return jsonify({"ok": True})
    finally:
        db.close()


@inbounds_bp.delete("/<int:inbound_id>")
@require_permissions("inbounds:manage")
def delete_inbound(inbound_id: int):
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        row = db.get(InboundEndpoint, inbound_id)
        if not row or row.tenant_id != tenant.id:
            return jsonify({"error": "Not found"}), 404
        db.delete(row); db.commit()
        return jsonify({"ok": True})
    finally:
        db.close()
