from __future__ import annotations

import datetime as dt
import time
from typing import Any

import firebase_admin
from firebase_admin import credentials
from google.cloud import firestore

from config import Settings

ADMIN_ROLE_CODES = {
    "super_admin",
    "chair",
    "vice_chair",
    "vice_chair_internal",
    "vice_chair_external",
    "central_admin",
    "direction_coordinator",
    "region_coordinator",
    "district_coordinator",
    "institution_coordinator",
    "moderator",
}


class IcanFirestore:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        if not firebase_admin._apps:
            cred = credentials.Certificate(settings.credentials_path)
            firebase_admin.initialize_app(cred, {"projectId": settings.firebase_project_id})
        self.db = firestore.Client(
            project=settings.firebase_project_id,
            database=settings.firestore_database_id,
        )

    def get_user_by_telegram(self, tg_id: int) -> dict[str, Any] | None:
        snaps = (
            self.db.collection("users")
            .where("telegramId", "==", str(tg_id))
            .limit(1)
            .stream()
        )
        for snap in snaps:
            return snap.to_dict() | {"uid": snap.id}
        return None

    def link_telegram_account(
        self, code: str, tg_id: int, username: str | None
    ) -> tuple[bool, str, dict[str, Any] | None]:
        clean = code.strip().upper()
        ref = self.db.collection("telegramLinkCodes").document(clean)
        snap = ref.get()
        if not snap.exists:
            return False, "invalid", None

        data = snap.to_dict() or {}
        if data.get("used"):
            return False, "used", None
        if int(data.get("expiresAtMs", 0)) < int(time.time() * 1000):
            return False, "expired", None

        uid = data["userUid"]
        batch = self.db.batch()
        batch.update(
            self.db.collection("users").document(uid),
            {
                "telegramId": str(tg_id),
                "telegramUsername": (username or "")[:64],
                "updatedAt": firestore.SERVER_TIMESTAMP,
            },
        )
        batch.update(ref, {"used": True})
        batch.commit()

        user_doc = self.db.collection("users").document(uid).get().to_dict()
        return True, "ok", user_doc

    def get_latest_application(self, uid: str) -> dict[str, Any] | None:
        snaps = (
            self.db.collection("applications")
            .where("applicantUid", "==", uid)
            .limit(10)
            .stream()
        )
        items = [s.to_dict() | {"id": s.id} for s in snaps]
        if not items:
            return None
        items.sort(
            key=lambda x: getattr(x.get("createdAt"), "timestamp", lambda: 0)(),
            reverse=True,
        )
        return items[0]

    def get_id_card(self, uid: str) -> dict[str, Any] | None:
        snaps = (
            self.db.collection("idCards")
            .where("ownerUid", "==", uid)
            .limit(1)
            .stream()
        )
        for snap in snaps:
            return snap.to_dict()
        return None

    def get_notifications(self, uid: str, limit: int = 8) -> list[dict[str, Any]]:
        snaps = (
            self.db.collection("notifications")
            .where("userUid", "==", uid)
            .limit(20)
            .stream()
        )
        items = [s.to_dict() | {"id": s.id} for s in snaps]
        items.sort(
            key=lambda x: getattr(x.get("createdAt"), "timestamp", lambda: 0)(),
            reverse=True,
        )
        return items[:limit]

    def is_admin(self, tg_id: int) -> bool:
        if tg_id in self.settings.bootstrap_admin_tg_ids:
            return True
        user = self.get_user_by_telegram(tg_id)
        if not user:
            return False
        role_snap = self.db.collection("userRoles").document(user["uid"]).get()
        if not role_snap.exists:
            return False
        return (role_snap.to_dict() or {}).get("roleCode") in ADMIN_ROLE_CODES

    def list_pending_applications(self, limit: int = 10) -> list[dict[str, Any]]:
        snaps = (
            self.db.collection("applications")
            .where("status", "==", "pending")
            .limit(limit)
            .stream()
        )
        return [s.to_dict() | {"id": s.id} for s in snaps]

    def get_stats(self) -> dict[str, int]:
        users = len(list(self.db.collection("users").select([]).stream()))
        pending = len(
            list(
                self.db.collection("applications")
                .where("status", "==", "pending")
                .select([])
                .stream()
            )
        )
        cards = len(list(self.db.collection("idCards").select([]).stream()))
        certs = len(list(self.db.collection("certificates").select([]).stream()))
        return {
            "users": users,
            "pending": pending,
            "cards": cards,
            "certs": certs,
        }

    def approve_application(
        self, app_id: str, approved_tier: str, actor_tg_id: int
    ) -> tuple[bool, str]:
        app_ref = self.db.collection("applications").document(app_id)
        app_snap = app_ref.get()
        if not app_snap.exists:
            return False, "Ariza topilmadi."

        app = app_snap.to_dict() or {}
        if app.get("status") == "approved":
            return False, f"Allaqachon tasdiqlangan: {app.get('assignedIcanId')}"

        country = (app.get("countryCode") or "UZ").upper()[:4]
        counter_ref = self.db.collection("counters").document(country)

        transaction = self.db.transaction()

        @firestore.transactional
        def _txn(tx: firestore.Transaction) -> str:
            c_snap = counter_ref.get(transaction=tx)
            last_num = int((c_snap.to_dict() or {}).get("lastNumber", 0)) if c_snap.exists else 0
            next_num = last_num + 1
            ican_id = f"ICAN-{country}-{next_num:06d}"

            today = dt.date.today()
            expiry = today.replace(year=today.year + 2)

            tx.set(
                counter_ref,
                {
                    "countryCode": country,
                    "lastNumber": next_num,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                },
            )
            tx.set(
                self.db.collection("idCards").document(ican_id),
                {
                    "icanId": ican_id,
                    "ownerUid": app["applicantUid"],
                    "displayName": (app.get("fullName") or "")[:120],
                    "statusTier": approved_tier,
                    "countryCode": country,
                    "region": (app.get("region") or "")[:100],
                    "cardStatus": "active",
                    "isMinor": bool(app.get("isMinor", False)),
                    "issuedAt": today.isoformat(),
                    "expiresAt": expiry.isoformat(),
                    "qrToken": f"QR-{ican_id}",
                },
            )
            tx.update(
                app_ref,
                {
                    "status": "approved",
                    "approvedTier": approved_tier,
                    "assignedIcanId": ican_id,
                    "reviewerUid": f"tg_{actor_tg_id}",
                    "reviewNote": "Approved via Telegram Bot",
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                },
            )
            tx.update(
                self.db.collection("users").document(app["applicantUid"]),
                {
                    "membershipTier": approved_tier,
                    "icanId": ican_id,
                    "updatedAt": firestore.SERVER_TIMESTAMP,
                },
            )
            tx.set(
                self.db.collection("notifications").document(),
                {
                    "userUid": app["applicantUid"],
                    "titleUz": f"Tabriklaymiz! ICAN ID berildi: {ican_id}",
                    "titleEn": f"Congratulations! ICAN ID issued: {ican_id}",
                    "titleRu": f"Поздравляем! Выдан ICAN ID: {ican_id}",
                    "bodyUz": "Raqamli ID-kartangiz My ICAN kabinetida va botda faol.",
                    "bodyEn": "Your digital ID card is now active in My ICAN and the bot.",
                    "bodyRu": "Ваша цифровая ID-карта активна в My ICAN и в боте.",
                    "type": "approval",
                    "isRead": False,
                    "createdAt": firestore.SERVER_TIMESTAMP,
                },
            )
            tx.set(
                self.db.collection("auditLogs").document(),
                {
                    "actorUid": f"tg_{actor_tg_id}",
                    "actorEmail": f"telegram:{actor_tg_id}",
                    "action": "application.approve",
                    "entityType": "application",
                    "entityId": app_id,
                    "summary": f"{app.get('fullName')} → {ican_id} ({approved_tier})",
                    "reason": "Telegram Bot Admin",
                    "createdAt": firestore.SERVER_TIMESTAMP,
                },
            )
            return ican_id

        ican_id = _txn(transaction)
        return True, ican_id
