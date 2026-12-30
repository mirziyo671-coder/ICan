import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    bot_token: str
    firebase_project_id: str
    firestore_database_id: str
    credentials_path: str
    public_web_url: str
    bootstrap_admin_tg_ids: set[int]


def load_settings() -> Settings:
    token = os.getenv("BOT_TOKEN", "").strip()
    if not token:
        raise RuntimeError("BOT_TOKEN is missing in environment / .env")

    raw_admins = os.getenv("BOOTSTRAP_ADMIN_TG_IDS", "")
    admin_ids = {
        int(x.strip()) for x in raw_admins.split(",") if x.strip().isdigit()
    }

    return Settings(
        bot_token=token,
        firebase_project_id=os.getenv("FIREBASE_PROJECT_ID", "gen-lang-client-0312721986").strip(),
        firestore_database_id=os.getenv(
            "FIRESTORE_DATABASE_ID",
            "ai-studio-ae96e6a9-8d24-4bbe-916d-0eb947db6846",
        ).strip(),
        credentials_path=os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "./serviceAccountKey.json").strip(),
        public_web_url=os.getenv("PUBLIC_WEB_URL", "https://icanglobal.org").rstrip("/"),
        bootstrap_admin_tg_ids=admin_ids,
    )
