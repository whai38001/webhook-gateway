from __future__ import annotations

from collections import defaultdict
from datetime import datetime
from typing import List

from flask import Blueprint, request, jsonify
from sqlalchemy import func, or_, cast, String, and_
from sqlalchemy.orm import Session
from sqlalchemy import text

from ..database import SessionLocal
from ..models import WebhookEvent, ImportJob
from ..tasks import process_event_task
from ..rbac import require_permissions


events_bp = Blueprint("events", __name__, url_prefix="/api/events")


@events_bp.route("", methods=["GET"])
@require_permissions("events:read")
def list_events():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        limit = min(int(request.args.get("limit", 100)), 500)
        offset = max(int(request.args.get("offset", 0)), 0)
        # ensure additive column exists to avoid ORM selecting missing column
        try:
            db.execute(text("ALTER TABLE webhook_events ADD COLUMN IF NOT EXISTS import_job_id integer"))
            db.commit()
        except Exception:
            db.rollback()
        query = _apply_filters(db.query(WebhookEvent).filter(WebhookEvent.tenant_id == tenant.id))
        rows: List[WebhookEvent] = (
            query.order_by(WebhookEvent.received_at.desc()).offset(offset).limit(limit).all()
        )
        def row_to_dict(r: WebhookEvent):
            return {
                "id": r.id,
                "event_id": r.event_id,
                "event_type": r.event_type,
                "received_at": r.received_at.isoformat(),
                "processing_status": r.processing_status,
                "payload": r.payload,
                "source_inbound_code": getattr(r, "source_inbound_code", None),
                "source_ip": getattr(r, "source_ip", None),
            }
        return jsonify([row_to_dict(r) for r in rows])
    finally:
        db.close()


@events_bp.route("/count", methods=["GET"])
@require_permissions("events:read")
def count_events():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        query = _apply_filters(db.query(WebhookEvent).filter(WebhookEvent.tenant_id == tenant.id))
        total = query.count()
        return jsonify({"count": int(total)})
    finally:
        db.close()


@events_bp.route("/aggregate/daily", methods=["GET"])
@require_permissions("events:read")
def aggregate_daily():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        range_param = (request.args.get("range") or "7d").lower()
        from datetime import datetime as _dt, timedelta as _td
        cutoff = None
        if range_param == "24h":
            cutoff = _dt.utcnow() - _td(hours=24)
        elif range_param == "7d":
            cutoff = _dt.utcnow() - _td(days=7)
        elif range_param == "30d":
            cutoff = _dt.utcnow() - _td(days=30)
        q = db.query(
            func.date(WebhookEvent.received_at).label("d"),
            func.count(WebhookEvent.id),
        ).filter(WebhookEvent.tenant_id == tenant.id)
        if cutoff is not None:
            q = q.filter(WebhookEvent.received_at >= cutoff)
        results = q.group_by(func.date(WebhookEvent.received_at)).order_by(func.date(WebhookEvent.received_at)).all()
        data = [{"date": str(d), "count": int(c)} for d, c in results]
        return jsonify(data)
    finally:
        db.close()


@events_bp.route("/inbounds", methods=["GET"])
@require_permissions("events:read")
def list_inbound_codes():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        rows = (
            db.query(WebhookEvent.source_inbound_code)
            .filter(WebhookEvent.tenant_id == tenant.id, WebhookEvent.source_inbound_code.isnot(None))
            .group_by(WebhookEvent.source_inbound_code)
            .order_by(WebhookEvent.source_inbound_code)
            .all()
        )
        return jsonify([r[0] for r in rows if r[0]])
    finally:
        db.close()


@events_bp.route("/aggregate/inbound_daily", methods=["GET"])
@require_permissions("events:read")
def aggregate_inbound_daily():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        range_param = (request.args.get("range") or "7d").lower()
        from datetime import datetime as _dt, timedelta as _td
        cutoff = None
        if range_param == "24h": cutoff = _dt.utcnow() - _td(hours=24)
        elif range_param == "7d": cutoff = _dt.utcnow() - _td(days=7)
        elif range_param == "30d": cutoff = _dt.utcnow() - _td(days=30)
        base = db.query(
            func.date(WebhookEvent.received_at).label("d"),
            WebhookEvent.source_inbound_code,
            func.count(WebhookEvent.id),
        ).filter(WebhookEvent.tenant_id == tenant.id)
        if cutoff is not None:
            base = base.filter(WebhookEvent.received_at >= cutoff)
        base = _apply_filters(base)
        rows = (
            base.group_by(func.date(WebhookEvent.received_at), WebhookEvent.source_inbound_code)
            .order_by(func.date(WebhookEvent.received_at))
            .all()
        )
        data = [
            {"date": str(d), "code": c or "", "count": int(cnt)}
            for d, c, cnt in rows
        ]
        return jsonify(data)
    finally:
        db.close()


@events_bp.route("/types", methods=["GET"])
@require_permissions("events:read")
def list_types():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        rows = (
            db.query(WebhookEvent.event_type)
            .filter(WebhookEvent.tenant_id == tenant.id)
            .group_by(WebhookEvent.event_type)
            .order_by(WebhookEvent.event_type)
            .all()
        )
        return jsonify([r[0] for r in rows])
    finally:
        db.close()


@events_bp.route("/export", methods=["GET"])
@require_permissions("events:read")
def export_events():
    from flask import Response
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        fmt = (request.args.get("format") or "json").lower()
        base = db.query(WebhookEvent).filter(WebhookEvent.tenant_id == tenant.id)
        base = _apply_filters(base)

        def stream_json():
            yield "["
            first = True
            last_id = 0
            page_size = 1000
            while True:
                batch = (
                    base.filter(WebhookEvent.id > last_id)
                    .order_by(WebhookEvent.id.asc())
                    .limit(page_size)
                    .all()
                )
                if not batch:
                    break
                from json import dumps
                for r in batch:
                    row = {
                        "id": r.id,
                        "event_id": r.event_id,
                        "event_type": r.event_type,
                        "received_at": r.received_at.isoformat(),
                        "processing_status": r.processing_status,
                        "error_message": r.error_message,
                        "payload": r.payload,
                    }
                    chunk = dumps(row, ensure_ascii=False)
                    if first:
                        yield chunk
                        first = False
                    else:
                        yield "," + chunk
                    last_id = r.id
            yield "]"

        def stream_ndjson():
            last_id = 0
            page_size = 1000
            from json import dumps
            while True:
                batch = (
                    base.filter(WebhookEvent.id > last_id)
                    .order_by(WebhookEvent.id.asc())
                    .limit(page_size)
                    .all()
                )
                if not batch:
                    break
                for r in batch:
                    row = {
                        "id": r.id,
                        "event_id": r.event_id,
                        "event_type": r.event_type,
                        "received_at": r.received_at.isoformat(),
                        "processing_status": r.processing_status,
                        "error_message": r.error_message,
                        "payload": r.payload,
                    }
                    yield dumps(row, ensure_ascii=False) + "\n"
                    last_id = r.id

        def stream_csv():
            last_id = 0
            page_size = 1000
            header = "id,event_id,event_type,received_at,processing_status,error_message,payload\n"
            yield header
            import json as pyjson
            def esc(s: str) -> str:
                s = s.replace('"', '""')
                return f'"{s}"'
            while True:
                batch = (
                    base.filter(WebhookEvent.id > last_id)
                    .order_by(WebhookEvent.id.asc())
                    .limit(page_size)
                    .all()
                )
                if not batch:
                    break
                for r in batch:
                    payload = pyjson.dumps(r.payload, ensure_ascii=False)
                    line = ",".join([
                        str(r.id),
                        esc(r.event_id or ""),
                        esc(r.event_type or ""),
                        esc(r.received_at.isoformat()),
                        esc(r.processing_status or ""),
                        esc(r.error_message or ""),
                        esc(payload),
                    ]) + "\n"
                    yield line
                    last_id = r.id

        from datetime import datetime as _dt
        ts = _dt.utcnow().strftime("%Y%m%d_%H%M%S")
        if fmt == "ndjson":
            resp = Response(stream_ndjson(), mimetype="application/x-ndjson")
            resp.headers['Content-Disposition'] = f'attachment; filename=events_{ts}.ndjson'
            return resp
        if fmt == "csv":
            resp = Response(stream_csv(), mimetype="text/csv")
            resp.headers['Content-Disposition'] = f'attachment; filename=events_{ts}.csv'
            return resp
        resp = Response(stream_json(), mimetype="application/json")
        resp.headers['Content-Disposition'] = f'attachment; filename=events_{ts}.json'
        return resp
    finally:
        db.close()


@events_bp.route("/aggregate/by-type", methods=["GET"])
@require_permissions("events:read")
def aggregate_by_type():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        base = db.query(WebhookEvent).filter(WebhookEvent.tenant_id == tenant.id)
        base = _apply_filters(base)
        results = base.with_entities(WebhookEvent.event_type, func.count(WebhookEvent.id)).group_by(WebhookEvent.event_type).order_by(func.count(WebhookEvent.id).desc()).all()
        data = [{"type": t, "count": int(c)} for t, c in results]
        return jsonify(data)
    finally:
        db.close()


@events_bp.route("/aggregate/status", methods=["GET"])
@require_permissions("events:read")
def aggregate_status():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        base = db.query(WebhookEvent).filter(WebhookEvent.tenant_id == tenant.id)
        base = _apply_filters(base)
        results = base.with_entities(WebhookEvent.processing_status, func.count(WebhookEvent.id)).group_by(WebhookEvent.processing_status).all()
        return jsonify([{ "status": s or "", "count": int(c)} for s, c in results])
    finally:
        db.close()


@events_bp.route("/aggregate/error_rate_daily", methods=["GET"])
@require_permissions("events:read")
def error_rate_daily():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        base = db.query(WebhookEvent).filter(WebhookEvent.tenant_id == tenant.id)
        base = _apply_filters(base)
        total = base.with_entities(func.date(WebhookEvent.received_at), func.count(WebhookEvent.id)).group_by(func.date(WebhookEvent.received_at)).all()
        err = base.filter(WebhookEvent.processing_status == 'error').with_entities(func.date(WebhookEvent.received_at), func.count(WebhookEvent.id)).group_by(func.date(WebhookEvent.received_at)).all()
        err_map = {str(d): int(c) for d, c in err}
        data = []
        for d, c in total:
            sd = str(d)
            e = err_map.get(sd, 0)
            rate = (e / int(c)) if c else 0.0
            data.append({"date": sd, "error": e, "total": int(c), "rate": rate})
        data.sort(key=lambda x: x["date"]) 
        return jsonify(data)
    finally:
        db.close()


def _apply_filters(query):
    event_type = request.args.get("type")
    types_csv = request.args.get("types")
    status = request.args.get("status")
    start = request.args.get("start")
    end = request.args.get("end")
    q = request.args.get("q")
    inbound = request.args.get("inbound")
    source_ip = request.args.get("source_ip") or request.args.get("ip")
    if event_type:
        query = query.filter(WebhookEvent.event_type == event_type)
    if types_csv:
        parts = [p.strip() for p in types_csv.split(",") if p.strip()]
        if parts:
            query = query.filter(WebhookEvent.event_type.in_(parts))
    if status:
        query = query.filter(WebhookEvent.processing_status == status)
    if inbound:
        query = query.filter(WebhookEvent.source_inbound_code == inbound)
    if source_ip:
        like_ip = f"%{source_ip}%"
        query = query.filter(WebhookEvent.source_ip.ilike(like_ip))
    if start:
        try:
            dt = _parse_iso_datetime(start)
            query = query.filter(WebhookEvent.received_at >= dt)
        except Exception:
            pass
    if end:
        try:
            dt = _parse_iso_datetime(end)
            query = query.filter(WebhookEvent.received_at <= dt)
        except Exception:
            pass
    if q:
        like = f"%{q}%"
        conditions = [
            WebhookEvent.event_id.ilike(like),
            WebhookEvent.event_type.ilike(like),
            cast(WebhookEvent.payload, String).ilike(like),
            # allow searching by source IP in the generic search box
            WebhookEvent.source_ip.ilike(like),
            # allow searching numeric primary key id
            cast(WebhookEvent.id, String).ilike(like),
        ]
        # also try exact match on integer id if q is digits
        try:
            q_int = int(q)
            from sqlalchemy import or_ as _or
            query = query.filter(_or(*conditions, WebhookEvent.id == q_int))
        except Exception:
            query = query.filter(or_(*conditions))
    return query


@events_bp.route("/<int:event_id>", methods=["GET"])
@require_permissions("events:read")
def get_event(event_id: int):
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        r = db.get(WebhookEvent, event_id)
        if not r or r.tenant_id != tenant.id:
            return jsonify({"error": "Not found"}), 404
        return jsonify(
            {
                "id": r.id,
                "event_id": r.event_id,
                "event_type": r.event_type,
                "received_at": r.received_at.isoformat(),
                "processing_status": r.processing_status,
                "error_message": r.error_message,
                "payload": r.payload,
                "source_inbound_code": getattr(r, "source_inbound_code", None),
                "source_ip": getattr(r, "source_ip", None),
            }
        )
    finally:
        db.close()


@events_bp.route("/<int:event_id>", methods=["DELETE"])
@require_permissions("events:write")
def delete_event(event_id: int):
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        r = db.get(WebhookEvent, event_id)
        if not r or r.tenant_id != tenant.id:
            return jsonify({"error": "Not found"}), 404
        db.delete(r)
        db.commit()
        return jsonify({"ok": True})
    finally:
        db.close()


@events_bp.route("/bulk_delete", methods=["POST"])
@require_permissions("events:write")
def bulk_delete():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        body = request.get_json(silent=True) or {}
        ids = body.get("ids") or []
        if not isinstance(ids, list) or not ids:
            return jsonify({"error": "ids required"}), 400
        q = db.query(WebhookEvent).filter(WebhookEvent.tenant_id == tenant.id, WebhookEvent.id.in_(ids))
        count = q.count()
        q.delete(synchronize_session=False)
        db.commit()
        return jsonify({"deleted": count})
    finally:
        db.close()


@events_bp.route("/import", methods=["POST"])
@require_permissions("events:write")
def import_events():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        body = request.get_json(silent=True) or {}
        mode = (body.get("mode") or "append").lower()
        events = body.get("events")
        csv_text = body.get("csv")
        rows = _parse_rows_from_payload(events=events, csv_text=csv_text)
        if not rows:
            return jsonify({"error": "provide events array or csv text"}), 400
        result = _perform_import(db=db, tenant_id=tenant.id, mode=mode, rows=rows, filename=None)
        return jsonify(result)
    finally:
        db.close()


@events_bp.route("/import_file", methods=["POST"])
@require_permissions("events:write")
def import_events_file():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        mode = (request.form.get("mode") or "append").lower()
        f = request.files.get("file")
        if not f:
            return jsonify({"error": "file required"}), 400
        name = (f.filename or "").lower()
        content = f.stream.read().decode("utf-8", errors="ignore")
        rows = []
        if name.endswith(".csv"):
            rows = _parse_rows_from_payload(events=None, csv_text=content)
        elif name.endswith(".json"):
            rows = _parse_rows_from_payload(events=__safe_json_array(content), csv_text=None)
        else:
            # Unknown filename: try both, prefer the one that yields more rows
            rows_json = _parse_rows_from_payload(events=__safe_json_array(content), csv_text=None)
            rows_csv = _parse_rows_from_payload(events=None, csv_text=content)
            rows = rows_csv if len(rows_csv) >= len(rows_json) else rows_json
        if not rows:
            return jsonify({"error": "no valid rows"}), 400
        result = _perform_import(db=db, tenant_id=tenant.id, mode=mode, rows=rows, filename=name)
        return jsonify(result)
    finally:
        db.close()


def __safe_json_array(text: str):
    import json as pyjson
    try:
        data = pyjson.loads(text)
        if isinstance(data, list):
            return data
        if isinstance(data, dict):
            return [data]
    except Exception:
        pass
    return []


def _parse_rows_from_payload(*, events, csv_text):
    rows = []
    from datetime import datetime as _dt
    if isinstance(events, list):
        for e in events:
            try:
                rows.append({
                    "event_id": str((e or {}).get("event_id") or ""),
                    "event_type": str((e or {}).get("event_type") or (e or {}).get("type") or "unknown"),
                    "payload": (e or {}).get("payload") or e or {},
                    "received_at": _dt.fromisoformat((e or {}).get("received_at")) if (e or {}).get("received_at") else _dt.utcnow(),
                })
            except Exception:
                continue
    elif isinstance(csv_text, str) and csv_text.strip():
        import csv as _csv, io as _io, json as _pyjson
        reader = _csv.DictReader(_io.StringIO(csv_text))
        for r in reader:
            try:
                payload_val = r.get("payload")
                payload = _pyjson.loads(payload_val) if payload_val else {k: v for k, v in r.items()}
                rows.append({
                    "event_id": r.get("event_id") or "",
                    "event_type": r.get("event_type") or r.get("type") or "unknown",
                    "payload": payload,
                    "received_at": _dt.fromisoformat(r.get("received_at")) if r.get("received_at") else _dt.utcnow(),
                })
            except Exception:
                continue
    return rows


def _perform_import(*, db: Session, tenant_id: int, mode: str, rows: list[dict], filename: str | None):
    # ensure schema additive changes exist (import_job_id column)
    try:
        db.execute(text("ALTER TABLE webhook_events ADD COLUMN IF NOT EXISTS import_job_id integer"))
        db.execute(text("CREATE INDEX IF NOT EXISTS ix_webhook_events_import_job_id ON webhook_events(import_job_id)"))
        db.commit()
    except Exception:
        db.rollback()

    job = ImportJob(tenant_id=tenant_id, mode=mode, filename=filename, status="processing")
    db.add(job); db.flush()
    job_id = job.id

    if mode == "overwrite":
        db.query(WebhookEvent).filter(WebhookEvent.tenant_id == tenant_id).delete(synchronize_session=False)
        db.commit()

    created = 0
    for r in rows:
        if not r.get("event_type"):
            continue
        w = WebhookEvent(
            tenant_id=tenant_id,
            event_id=r.get("event_id") or "",
            event_type=r.get("event_type") or "",
            payload=r.get("payload") or {},
            received_at=r.get("received_at"),
            processing_status="processed",
            import_job_id=job_id,
        )
        db.add(w)
        created += 1
    job.status = "done"; job.notes = f"imported={created}"
    db.commit()
    return {"imported": created, "mode": mode, "job_id": job_id}


def _parse_iso_datetime(s: str) -> datetime:
    # Accept both ...Z and +-offset forms
    try:
        if s.endswith("Z"):
            s = s[:-1] + "+00:00"
        return datetime.fromisoformat(s)
    except Exception:
        # Fallback: strip timezone and parse naive
        return datetime.fromisoformat(s.replace("Z", ""))


@events_bp.route("/reprocess/<int:event_id>", methods=["POST"])
@require_permissions("events:write")
def reprocess_event(event_id: int):
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        ev = db.get(WebhookEvent, event_id)
        if not ev or ev.tenant_id != tenant.id:
            return jsonify({"error": "Not found"}), 404
        ev.processing_status = "queued"
        ev.error_message = None
        db.add(ev); db.commit()
        process_event_task.delay(ev.id)
        return jsonify({"ok": True})
    finally:
        db.close()


@events_bp.route("/import_template", methods=["GET"])
@require_permissions("events:read")
def import_template():
    fmt = (request.args.get("format") or "csv").lower()
    if fmt == "json":
        sample = [
            {"event_type": "deploy.succeeded", "event_id": "evt_1", "received_at": "2025-08-15T10:00:00", "payload": {"service": "api", "version": "1.2.3"}},
            {"event_type": "deploy.failed", "event_id": "evt_2", "payload": {"service": "web", "error": "timeout"}},
        ]
        return jsonify(sample)
    # CSV template
    csv_text = "event_id,event_type,received_at,payload\n" \
               "evt_1,deploy.succeeded,2025-08-15T10:00:00,{\"service\":\"api\",\"version\":\"1.2.3\"}\n" \
               "evt_2,deploy.failed,,{\"service\":\"web\",\"error\":\"timeout\"}\n"
    return app.response_class(csv_text, mimetype="text/csv")


@events_bp.route("/import_jobs", methods=["GET"])
@require_permissions("events:read")
def list_import_jobs():
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        rows = (
            db.query(ImportJob)
            .filter(ImportJob.tenant_id == tenant.id)
            .order_by(ImportJob.created_at.desc())
            .limit(200)
            .all()
        )
        return jsonify([
            {"id": r.id, "mode": r.mode, "status": r.status, "filename": r.filename, "notes": r.notes, "created_at": r.created_at.isoformat()}
            for r in rows
        ])
    finally:
        db.close()


@events_bp.route("/rollback_import/<int:job_id>", methods=["POST"])
@require_permissions("events:write")
def rollback_import(job_id: int):
    db: Session = SessionLocal()
    try:
        tenant = getattr(request, "tenant", None)
        if tenant is None:
            return jsonify({"error": "Unauthorized"}), 401
        job = db.get(ImportJob, job_id)
        if not job or job.tenant_id != tenant.id:
            return jsonify({"error": "Not found"}), 404
        deleted = (
            db.query(WebhookEvent)
            .filter(WebhookEvent.tenant_id == tenant.id, WebhookEvent.import_job_id == job.id)
            .delete(synchronize_session=False)
        )
        db.commit()
        return jsonify({"rolled_back": deleted})
    finally:
        db.close()
