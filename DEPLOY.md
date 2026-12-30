# ICAN GLOBAL — Ishga tushirish va Deploy qo‘llanmasi

Ushbu qo‘llanma veb-platforma (React + Vite + Firebase) va Telegram bot (`telegram-bot/`, Python + aiogram 3) ni production muhitiga joylashtirish tartibini tushuntiradi.

---

## 1. Xavfsizlik eslatmalari (muhim)

1. `telegram-bot/serviceAccountKey.json`, `.env` va `BOT_TOKEN` hech qachon GitHub repozitoriyasiga joylanmasligi kerak (`.gitignore` ga qo‘shilganligini tekshiring).
2. Firebase loyihasidagi **Firestore Security Rules** (`firestore.rules`) ni o‘zgarishlardan keyin qayta deploy qiling.
3. Voyaga yetmagan (18 yoshdan kichik) arizachilar uchun ota-ona/vasiy ismi, qarindoshlik darajasi va telefon raqami majburiy tekshiriladi — ma’muriyat ularni tasdiqlashdan oldin bog‘lanib tekshirishi tavsiya etiladi.

---

## 2. Frontendni Firebase Hosting ga deploy qilish

```bash
npm install
npm run build
```

Agar Firebase CLI o‘rnatilmagan bo‘lsa:

```bash
npm install -g firebase-tools
firebase login
firebase init hosting   # public directory: dist, single-page app: Yes
```

`firebase.json` da Firestore bazasi va qoidalarini ham ko‘rsating:

```json
{
  "hosting": {
    "public": "dist",
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
    "rewrites": [{ "source": "**", "destination": "/index.html" }]
  },
  "firestore": {
    "rules": "firestore.rules"
  }
}
```

Keyin deploy qiling:

```bash
firebase deploy --only hosting,firestore:rules
```

---

## 3. Environment o‘zgaruvchilari

- `.env.example` dan `.env.local` nusxa oling (frontend uchun):
  - `VITE_TELEGRAM_BOT_USERNAME` — masalan `ican_global_bot` (`@` belgisiz).
- Telegram bot uchun `telegram-bot/.env.example` dan `telegram-bot/.env` yarating:
  - `BOT_TOKEN` — `@BotFather` dan olingan token.
  - `FIREBASE_CREDENTIALS` — `serviceAccountKey.json` fayl yo‘li.
  - `FIRESTORE_DATABASE_ID` — `ai-studio-ae96e6a9-8d24-4bbe-916d-0eb947db6846`
  - `PUBLIC_WEB_URL` — veb-sayt manzili (QR tekshirish havolasi uchun).
  - `ADMIN_TELEGRAM_IDS` — vergul bilan ajratilgan admin Telegram ID lar.

---

## 4. Telegram botni serverda ishga tushirish (Docker)

```bash
cd telegram-bot
cp .env.example .env
# .env ni to'ldiring va serviceAccountKey.json ni joylang
docker build -t ican-telegram-bot .
docker run -d --name ican-bot --restart unless-stopped \
  --env-file .env \
  -v $(pwd)/serviceAccountKey.json:/app/serviceAccountKey.json:ro \
  ican-telegram-bot
```

---

## 5. Tavsiya etiladigan Firebase Functions (keyingi bosqich)

Production yuklamasi oshganda quyidagi server-side triggerlarni **Cloud Functions (2nd gen)** ga ko‘chirish tavsiya etiladi:

- `onDocumentCreated("notifications/{id}")` — foydalanuvchining `telegramId` si bo‘lsa, avtomatik Telegram push xabar yuborish.
- `onDocumentUpdated("applications/{id}")` — ariza holati o‘zgarganda email/Telegram xabarnoma.
- `onDocumentCreated("gdprRequests/{id}")` — o‘chirish so‘rovi tushganda ma’muriyatga ogohlantirish.
