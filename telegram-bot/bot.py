from __future__ import annotations

import asyncio
import logging

from aiogram import Bot, Dispatcher, F, Router
from aiogram.filters import Command, CommandObject, CommandStart
from aiogram.types import (
    BufferedInputFile,
    CallbackQuery,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    Message,
)

from config import load_settings
from firebase_service import IcanFirestore
from qr_card import build_id_card_png

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ican-bot")

settings = load_settings()
store = IcanFirestore(settings)
router = Router()

# Lightweight in-memory language preference (persisted per session; synced once linked)
user_langs: dict[int, str] = {}

TEXTS = {
    "uz": {
        "welcome": (
            "Assalomu alaykum! <b>ICAN GLOBAL</b> rasmiy botiga xush kelibsiz.\n\n"
            "Tilni tanlang yoki veb-saytdagi <b>My ICAN</b> kabinetingizdan olingan kod bilan profilingizni ulang:\n"
            "<code>/link KOD</code>"
        ),
        "not_linked": (
            "Telegram hisobingiz hali ICAN profiliga ulanmagan.\n"
            f"Saytga kiring: {settings.public_web_url}\n"
            "<b>My ICAN → Telegram bot</b> bo‘limidan 8 belgili kod oling va yuboring:\n"
            "<code>/link KOD</code>"
        ),
        "linked_ok": "✅ Profil muvaffaqiyatli ulandi! Endi /status, /idcard va /notifications buyruqlaridan foydalanishingiz mumkin.",
        "link_err": "❌ Kod noto‘g‘ri, ishlatilgan yoki muddati tugagan. Saytdan yangi kod oling.",
        "no_card": "Sizga hali raqamli ID-karta berilmagan. /status orqali ariza holatini tekshiring.",
        "no_notifs": "Hozircha yangi bildirishnomalar yo‘q.",
        "admin_only": "Bu buyruq faqat vakolatli ICAN administratorlari uchun.",
    },
    "en": {
        "welcome": (
            "Welcome to the official <b>ICAN GLOBAL</b> bot!\n\n"
            "Choose a language or link your <b>My ICAN</b> web account using a one-time code:\n"
            "<code>/link CODE</code>"
        ),
        "not_linked": (
            "Your Telegram account is not linked to an ICAN profile yet.\n"
            f"Open {settings.public_web_url}\n"
            "Generate a one-time code in <b>My ICAN → Telegram bot</b> and send:\n"
            "<code>/link CODE</code>"
        ),
        "linked_ok": "✅ Account linked successfully! You can now use /status, /idcard, and /notifications.",
        "link_err": "❌ Invalid, used, or expired code. Please generate a new code on the website.",
        "no_card": "Your digital ID card has not been issued yet. Check /status for application updates.",
        "no_notifs": "No notifications yet.",
        "admin_only": "This command is restricted to authorized ICAN administrators.",
    },
    "ru": {
        "welcome": (
            "Добро пожаловать в официальный бот <b>ICAN GLOBAL</b>!\n\n"
            "Выберите язык или привяжите аккаунт <b>My ICAN</b> одноразовым кодом:\n"
            "<code>/link КОД</code>"
        ),
        "not_linked": (
            "Ваш Telegram ещё не привязан к профилю ICAN.\n"
            f"Откройте {settings.public_web_url}\n"
            "Получите код в разделе <b>My ICAN → Telegram bot</b> и отправьте:\n"
            "<code>/link КОД</code>"
        ),
        "linked_ok": "✅ Профиль успешно привязан! Используйте /status, /idcard и /notifications.",
        "link_err": "❌ Код неверный, использован или истёк. Создайте новый код на сайте.",
        "no_card": "Цифровая ID-карта ещё не выдана. Проверьте /status.",
        "no_notifs": "Новых уведомлений пока нет.",
        "admin_only": "Эта команда доступна только администраторам ICAN.",
    },
}


def get_lang(tg_id: int) -> str:
    return user_langs.get(tg_id, "uz")


def lang_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text="O‘zbekcha", callback_data="lang:uz"),
                InlineKeyboardButton(text="English", callback_data="lang:en"),
                InlineKeyboardButton(text="Русский", callback_data="lang:ru"),
            ]
        ]
    )


@router.message(CommandStart())
async def cmd_start(message: Message) -> None:
    lang = get_lang(message.from_user.id)
    await message.answer(TEXTS[lang]["welcome"], reply_markup=lang_keyboard(), parse_mode="HTML")


@router.callback_query(F.data.startswith("lang:"))
async def on_lang_choice(callback: CallbackQuery) -> None:
    lang = callback.data.split(":")[1]
    if lang not in TEXTS:
        lang = "uz"
    user_langs[callback.from_user.id] = lang
    await callback.answer(lang.upper())
    await callback.message.answer(
        f"Til: {lang.upper()}\n\n"
        "/status — A’zolik holati\n"
        "/idcard — ID-karta va QR-kod\n"
        "/notifications — Bildirishnomalar\n"
        "/link KOD — My ICAN bilan bog‘lash"
    )


@router.message(Command("link"))
async def cmd_link(message: Message, command: CommandObject) -> None:
    lang = get_lang(message.from_user.id)
    code = (command.args or "").strip()
    if not code:
        await message.answer(TEXTS[lang]["not_linked"], parse_mode="HTML")
        return

    ok, _reason, user_doc = store.link_telegram_account(
        code=code,
        tg_id=message.from_user.id,
        username=message.from_user.username,
    )
    if not ok:
        await message.answer(TEXTS[lang]["link_err"])
        return

    if user_doc and user_doc.get("preferredLang") in TEXTS:
        user_langs[message.from_user.id] = user_doc["preferredLang"]
    name = f"{user_doc.get('firstName', '')} {user_doc.get('lastName', '')}".strip() if user_doc else ""
    await message.answer(f"{TEXTS[get_lang(message.from_user.id)]['linked_ok']}\n👤 {name}")


@router.message(Command("status"))
async def cmd_status(message: Message) -> None:
    lang = get_lang(message.from_user.id)
    user = store.get_user_by_telegram(message.from_user.id)
    if not user:
        await message.answer(TEXTS[lang]["not_linked"], parse_mode="HTML")
        return

    app = store.get_latest_application(user["uid"])
    lines = [
        f"👤 <b>{user.get('firstName', '')} {user.get('lastName', '')}</b>",
        f"🆔 ICAN ID: <code>{user.get('icanId') or '—'}</code>",
        f"🏅 Maqom: {user.get('membershipTier', 'participant')}",
        f"⭐ Ballar: {user.get('pointsTotal', 0)}",
    ]
    if app:
        lines.append(f"📋 Oxirgi ariza: <b>{app.get('status')}</b> ({app.get('requestedTier')})")
    await message.answer("\n".join(lines), parse_mode="HTML")


@router.message(Command("idcard"))
async def cmd_idcard(message: Message) -> None:
    lang = get_lang(message.from_user.id)
    user = store.get_user_by_telegram(message.from_user.id)
    if not user:
        await message.answer(TEXTS[lang]["not_linked"], parse_mode="HTML")
        return

    card = store.get_id_card(user["uid"])
    if not card:
        await message.answer(TEXTS[lang]["no_card"])
        return

    png_bytes = build_id_card_png(card, settings.public_web_url)
    verify_url = f"{settings.public_web_url}/?verify={card['icanId']}"
    await message.answer_photo(
        BufferedInputFile(png_bytes, filename=f"{card['icanId']}.png"),
        caption=(
            f"<b>{card.get('displayName')}</b>\n"
            f"ICAN ID: <code>{card['icanId']}</code>\n"
            f"Tekshirish: {verify_url}"
        ),
        parse_mode="HTML",
    )


@router.message(Command("notifications"))
async def cmd_notifications(message: Message) -> None:
    lang = get_lang(message.from_user.id)
    user = store.get_user_by_telegram(message.from_user.id)
    if not user:
        await message.answer(TEXTS[lang]["not_linked"], parse_mode="HTML")
        return

    items = store.get_notifications(user["uid"])
    if not items:
        await message.answer(TEXTS[lang]["no_notifs"])
        return

    title_key = "titleUz" if lang == "uz" else "titleRu" if lang == "ru" else "titleEn"
    body_key = "bodyUz" if lang == "uz" else "bodyRu" if lang == "ru" else "bodyEn"
    chunks = [f"• <b>{n.get(title_key, '')}</b>\n  {n.get(body_key, '')}" for n in items]
    await message.answer("\n\n".join(chunks), parse_mode="HTML")


# ─── Simple Admin Commands (Firestore RBAC Verified) ─────────────────────────


@router.message(Command("stats"))
async def cmd_stats(message: Message) -> None:
    lang = get_lang(message.from_user.id)
    if not store.is_admin(message.from_user.id):
        await message.answer(TEXTS[lang]["admin_only"])
        return

    s = store.get_stats()
    await message.answer(
        "📊 <b>ICAN GLOBAL Statistika</b>\n\n"
        f"👥 Foydalanuvchilar: <b>{s['users']}</b>\n"
        f"⏳ Kutilayotgan arizalar: <b>{s['pending']}</b>\n"
        f"🪪 ID-kartalar: <b>{s['cards']}</b>\n"
        f"📜 Sertifikatlar: <b>{s['certs']}</b>",
        parse_mode="HTML",
    )


@router.message(Command("pending"))
async def cmd_pending(message: Message) -> None:
    lang = get_lang(message.from_user.id)
    if not store.is_admin(message.from_user.id):
        await message.answer(TEXTS[lang]["admin_only"])
        return

    apps = store.list_pending_applications(limit=10)
    if not apps:
        await message.answer("Kutilayotgan arizalar yo‘q.")
        return

    lines = [
        f"• <code>{a['id']}</code> — <b>{a.get('fullName')}</b> ({a.get('region')}, {a.get('requestedTier')})"
        for a in apps
    ]
    lines.append("\nTasdiqlash: <code>/approve APP_ID official_member</code>")
    await message.answer("\n".join(lines), parse_mode="HTML")


@router.message(Command("approve"))
async def cmd_approve(message: Message, command: CommandObject) -> None:
    lang = get_lang(message.from_user.id)
    if not store.is_admin(message.from_user.id):
        await message.answer(TEXTS[lang]["admin_only"])
        return

    parts = (command.args or "").split()
    if len(parts) < 2:
        await message.answer("Format: <code>/approve APP_ID official_member</code>", parse_mode="HTML")
        return

    app_id, tier = parts[0], parts[1]
    ok, result = store.approve_application(app_id, tier, message.from_user.id)
    if ok:
        await message.answer(f"✅ Tasdiqlandi! ICAN ID: <code>{result}</code>", parse_mode="HTML")
    else:
        await message.answer(f"❌ {result}")


async def main() -> None:
    bot = Bot(token=settings.bot_token)
    dp = Dispatcher()
    dp.include_router(router)
    logger.info("ICAN GLOBAL Telegram bot started.")
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
