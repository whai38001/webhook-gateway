import os
from dataclasses import dataclass


def get_env(name: str, default: str | None = None) -> str:
    value = os.getenv(name, default)
    if value is None:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


@dataclass
class Settings:
    environment: str = os.getenv("ENV", "development")
    debug: bool = os.getenv("DEBUG", "false").lower() == "true"

    # Database & Redis
    database_url: str = os.getenv("DATABASE_URL", "sqlite:////data/app.db")
    redis_url: str = os.getenv("REDIS_URL", "redis://redis:6379/0")

    # Security
    # Incoming webhooks use Standard Webhooks secret per-tenant
    # API uses a per-tenant API key (simple) or OAuth (extendable)
    jwt_secret: str = os.getenv("JWT_SECRET", "dev-insecure-change-me")

    # OAuth (GitHub example)
    github_client_id: str | None = os.getenv("GITHUB_CLIENT_ID")
    github_client_secret: str | None = os.getenv("GITHUB_CLIENT_SECRET")
    oauth_redirect_base: str = os.getenv("OAUTH_REDIRECT_BASE", "http://localhost:5173")
    # Demo helpers
    enable_demo: bool = os.getenv("ENABLE_DEMO", "false").lower() == "true"

    # Webhook verification relaxation (for simple testing)
    allow_unsigned_webhooks: bool = os.getenv("ALLOW_UNSIGNED_WEBHOOKS", "false").lower() == "true"
    default_event_type: str = os.getenv("DEFAULT_EVENT_TYPE", "custom.event")
    auto_generate_event_id: bool = os.getenv("AUTO_GENERATE_EVENT_ID", "true").lower() == "true"


settings = Settings()