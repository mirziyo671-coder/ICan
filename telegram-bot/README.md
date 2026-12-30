# ICAN GLOBAL — Telegram Bot (Python + aiogram 3 + Firebase Admin)

Ushbu bot veb-platforma bilan **bitta Firestore ma’lumotlar bazasi** (`ai-studio-ae96e6a9-8d24-4bbe-916d-0eb947db6846`) orqali sinxron ishlaydi.

## Imkoniyatlar
- `/start` — Til tanlash (`uz` / `en` / `ru`)
- `/link KOD` — **My ICAN** veb-kabinetidan olingan bir martalik 8 belgili kod bilan profilni bog‘lash
- `/status` — A’zolik holati, maqom, ballar va oxirgi ariza natijasi
- `/idcard` — Haqiqiy QR-kodli raqamli **ICAN ID-karta (PNG)** olish
- `/notifications` — Shaxsiy bildirishnomalarni ko‘rish
- **Admin buyruqlari** (Firestore `userRoles` orqali tekshiriladi):
  - `/stats` — Umumiy statistika
  - `/pending` — Kutilayotgan arizalar ro‘yxati
  - `/approve <APP_ID> <TIER>` — Arizani tasdiqlash va tranzaksion ICAN ID berish

## Ishga tushirish

1. Telegram `@BotFather` dan bot token oling.
2. Firebase Console → *Project Settings → Service accounts* bo‘limidan `serviceAccountKey.json` yuklab olib, shu papkaga joylang (hech qachon GitHub ga yuklamang!).
3. `.env.example` dan `.env` nusxa olib to‘ldiring.
4. Ishga tushiring:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python bot.py
```

### Docker bilan ishga tushirish

```bash
docker build -t ican-bot .
docker run --env-file .env -v $(pwd)/serviceAccountKey.json:/app/serviceAccountKey.json:ro ican-bot
```
