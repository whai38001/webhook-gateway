from __future__ import annotations

import os
from flask import Flask, jsonify, request
from flask_cors import CORS

from .database import Base, engine
from .models import Tenant, User
from .routes.webhooks import webhooks_bp
from .routes.events import events_bp
from .routes.auth import auth_bp
from .routes.oauth import oauth_bp
from .routes.rules import rules_bp
from .routes.users import users_bp
from .routes.simulate import simulate_bp
from .routes.demo import demo_bp
from .routes.inbounds import inbounds_bp
from .config import settings


def create_app() -> Flask:
    app = Flask(__name__)
    CORS(app)

    # Database init
    Base.metadata.create_all(bind=engine)

    # Seed a default tenant in development
    if settings.environment in ("development", "production") and settings.enable_demo:
        from .database import SessionLocal
        from werkzeug.security import generate_password_hash

        db = SessionLocal()
        try:
            tenant = db.query(Tenant).first()
            if not tenant:
                tenant = Tenant(
                    name="dev",
                    api_key=Tenant.generate_api_key(),
                    webhook_secret=os.getenv("WEBHOOK_SECRET", "whsec_dev_base64_secret"),
                )
                db.add(tenant)
                db.flush()
                # default admin user
                user = User(
                    tenant_id=tenant.id,
                    email="admin@example.com",
                    password_hash=generate_password_hash("admin123"),
                    role="admin",
                )
                db.add(user)
                db.commit()
                print("Seeded tenant with API key:", tenant.api_key)
                print("Seeded admin user:", "admin@example.com" , "password=admin123")
        finally:
            db.close()

    # Blueprints
    app.register_blueprint(webhooks_bp)
    app.register_blueprint(events_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(oauth_bp)
    app.register_blueprint(rules_bp)
    app.register_blueprint(simulate_bp)
    app.register_blueprint(demo_bp)
    app.register_blueprint(inbounds_bp)
    app.register_blueprint(users_bp)

    # Simple auth middleware: allow Bearer JWT or X-API-Key
    from .database import SessionLocal
    import jwt

    @app.before_request
    def authenticate_api_key():
        path = request.path or ""
        if not path.startswith("/api"):
            return None
        if path == "/api/health":
            return None
        # Webhook ingestion now requires API key (or Bearer) to resolve tenant
        # Public token issuance is open
        if path == "/api/auth/token":
            return None
        # Public captcha for login
        if path == "/api/auth/captcha":
            return None
        if path.startswith("/api/oauth/"):
            return None
        # Prefer Authorization: Bearer <token>
        auth = request.headers.get("Authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth.split(" ", 1)[1]
            try:
                payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
            except Exception:
                return jsonify({"error": "invalid token"}), 401
            from .models import Tenant, User
            db = SessionLocal()
            try:
                user = db.get(User, int(payload.get("sub", 0)))
                tenant = db.get(Tenant, int(payload.get("tenant_id", 0))) if user else None
                if not user or not tenant or user.tenant_id != tenant.id:
                    return jsonify({"error": "invalid token context"}), 403
                setattr(request, "tenant", tenant)
                setattr(request, "user", user)
            finally:
                db.close()
            return None
        # Fallback: X-API-Key
        from .models import Tenant
        api_key = request.headers.get("X-API-Key")
        if api_key:
            db = SessionLocal()
            try:
                tenant = db.query(Tenant).filter(Tenant.api_key == api_key).first()
                if not tenant:
                    return jsonify({"error": "Invalid API key"}), 403
                setattr(request, "tenant", tenant)
            finally:
                db.close()
            return None
        return jsonify({"error": "Unauthorized"}), 401

    @app.get("/api/health")
    def health():
        return jsonify({"ok": True})

    return app


app = create_app()
