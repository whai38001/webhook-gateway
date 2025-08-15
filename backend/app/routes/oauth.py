from __future__ import annotations

import os
from urllib.parse import urlencode

from authlib.integrations.requests_client import OAuth2Session
from flask import Blueprint, jsonify, redirect, request
from sqlalchemy.orm import Session

from ..config import settings
from ..database import SessionLocal
from ..models import Tenant, User
from werkzeug.security import generate_password_hash


oauth_bp = Blueprint("oauth", __name__, url_prefix="/api/oauth")

GITHUB_AUTH_URL = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token"
GITHUB_USER_API = "https://api.github.com/user"


@oauth_bp.route("/github/login", methods=["GET"])
def github_login():
    if not (settings.github_client_id and settings.github_client_secret):
        return jsonify({"error": "GitHub OAuth not configured"}), 400

    redirect_uri = f"{settings.oauth_redirect_base}/oauth/callback"
    params = {
        "client_id": settings.github_client_id,
        "redirect_uri": redirect_uri,
        "scope": "read:user user:email",
    }
    return redirect(f"{GITHUB_AUTH_URL}?{urlencode(params)}")


@oauth_bp.route("/github/callback", methods=["GET"])
def github_callback():
    if not (settings.github_client_id and settings.github_client_secret):
        return jsonify({"error": "GitHub OAuth not configured"}), 400

    code = request.args.get("code")
    if not code:
        return jsonify({"error": "Missing code"}), 400

    client = OAuth2Session(settings.github_client_id, settings.github_client_secret)
    token = client.fetch_token(
        GITHUB_TOKEN_URL,
        code=code,
        headers={"Accept": "application/json"},
    )

    # Fetch user profile
    resp = client.get(GITHUB_USER_API, headers={"Accept": "application/json"})
    gh = resp.json()
    email = (gh.get("email") or gh.get("login") or "").lower()
    if not email:
        return jsonify({"error": "Failed to retrieve GitHub user"}), 400

    db: Session = SessionLocal()
    try:
        # attach to default tenant for demo, or map by domain
        tenant = db.query(Tenant).first()
        if not tenant:
            tenant = Tenant(name="dev", api_key=Tenant.generate_api_key(), webhook_secret=os.getenv("WEBHOOK_SECRET", "whsec_dev_base64_secret"))
            db.add(tenant)
            db.flush()
        user = db.query(User).filter(User.email == email).first()
        if not user:
            user = User(tenant_id=tenant.id, email=email, role="member", password_hash=generate_password_hash(os.urandom(8).hex()))
            db.add(user)
            db.commit()
        # redirect to frontend to store a short-lived API key usage or ask to exchange to JWT via /auth/token if password set
        return redirect(f"{settings.oauth_redirect_base}/?oauth=ok&email={email}")
    finally:
        db.close()
