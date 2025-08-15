from __future__ import annotations

import os
import time
from celery import Celery
from sqlalchemy.orm import Session

from .config import settings
from .database import SessionLocal
from .models import WebhookEvent


celery_app = Celery(
    "standard_webhooks_ext",
    broker=settings.redis_url,
    backend=settings.redis_url,
)


@celery_app.task(name="process_event")
def process_event_task(event_id: int) -> None:
    db: Session = SessionLocal()
    try:
        event = db.get(WebhookEvent, event_id)
        if not event:
            return
        try:
            # Simulate multi-step processing with retries
            time.sleep(0.5)
            event.processing_status = "processed"
            event.error_message = None
        except Exception as exc:  # noqa: BLE001
            event.processing_status = "error"
            event.error_message = str(exc)
        finally:
            db.add(event)
            db.commit()
    finally:
        db.close()
