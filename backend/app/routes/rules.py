from __future__ import annotations

from flask import Blueprint, jsonify, request
from sqlalchemy.orm import Session
from sqlalchemy import select

from ..database import SessionLocal
from ..models import WebhookRule
from ..rbac import require_permissions


rules_bp = Blueprint("rules", __name__, url_prefix="/api/rules")


@rules_bp.get("")
@require_permissions("rules:read")
def list_rules():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        rows = (
            db.execute(select(WebhookRule).where(WebhookRule.tenant_id == tenant.id).order_by(WebhookRule.position))
            .scalars()
            .all()
        )
        return jsonify([
            {
                "id": r.id,
                "name": r.name,
                "match_event_type": r.match_event_type,
                "action": r.action,
                "enabled": r.enabled,
                "position": r.position,
            }
            for r in rows
        ])
    finally:
        db.close()


@rules_bp.post("")
@require_permissions("rules:write")
def create_rule():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        data = request.get_json(silent=True) or {}
        rule = WebhookRule(
            tenant_id=tenant.id,
            name=data.get("name") or "New Rule",
            match_event_type=data.get("match_event_type") or "*",
            action=data.get("action") or "process",
            enabled=bool(data.get("enabled", True)),
            position=int(data.get("position", 0)),
        )
        db.add(rule)
        db.commit()
        return jsonify({"id": rule.id}), 201
    finally:
        db.close()


@rules_bp.put("/<int:rule_id>")
@require_permissions("rules:write")
def update_rule(rule_id: int):
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        rule = db.get(WebhookRule, rule_id)
        if not rule or rule.tenant_id != tenant.id:
            return jsonify({"error": "Not found"}), 404
        data = request.get_json(silent=True) or {}
        for key in ["name", "match_event_type", "action", "enabled", "position"]:
            if key in data:
                setattr(rule, key, data[key])
        db.add(rule)
        db.commit()
        return jsonify({"ok": True})
    finally:
        db.close()


@rules_bp.delete("/<int:rule_id>")
@require_permissions("rules:write")
def delete_rule(rule_id: int):
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        rule = db.get(WebhookRule, rule_id)
        if not rule or rule.tenant_id != tenant.id:
            return jsonify({"error": "Not found"}), 404
        db.delete(rule)
        db.commit()
        return jsonify({"ok": True})
    finally:
        db.close()


@rules_bp.put("/reorder")
@require_permissions("rules:write")
def reorder_rules():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        data = request.get_json(silent=True) or {}
        order = data.get("order") or []
        if not isinstance(order, list):
            return jsonify({"error": "order must be a list of rule ids"}), 400
        # Fetch existing rules for tenant
        rules = (
            db.execute(select(WebhookRule).where(WebhookRule.tenant_id == tenant.id))
            .scalars()
            .all()
        )
        id_to_rule = {r.id: r for r in rules}
        for idx, rid in enumerate(order):
            r = id_to_rule.get(int(rid))
            if r and r.tenant_id == tenant.id:
                r.position = idx
                db.add(r)
        db.commit()
        return jsonify({"ok": True})
    finally:
        db.close()
