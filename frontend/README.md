# KursHub: veb-sayt (o'quvchi tomoni)

Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS 4. Interfeys: o'zbek (lotin); barcha matnlar [src/lib/uz.ts](src/lib/uz.ts) da.

## Ishga tushirish

Oldin backend va baza kerak (`../README.md`): `docker compose up -d`, backend `npm run start:dev`.

```bash
cp .env.example .env.local
npm install
npm run dev        # http://localhost:3001
```

Port **3001** (backend 3000 da). Production tekshiruvi: `npm run build && npm start`.

## Sahifalar

| Manzil | Tavsif |
|---|---|
| `/` | Bosh sahifa: yangi kurslar (keshlanadi) |
| `/kurslar` | Katalog: qidiruv, yo'nalish, sahifalash |
| `/kurslar/[slug]` | Kurs: dastur, narx, bepul dars, sotib olish |
| `/kirish` | Telefon → Telegram bot → 6 xonali kod |
| `/kabinet` | Mening kurslarim va progress |
| `/o-qish/[courseId]` | Darslar, video pleyer, progress |
| `/ustoz` | Ustozlikka ariza: forma, kutish, rad etilgan (sabab bilan qayta yuborish) |
| `/ustoz/kurslar` | Ustoz: kurslarim va holatlari |
| `/ustoz/kurslar/yangi`, `/ustoz/kurslar/[id]` | Kurs yaratish va muharrir: modul/dars, tartiblash, video yuklash, ko'rib chiqishga yuborish, arxivlash |
| `/ustoz/daromad` | Qoldiq, ushlab turilgan summa, sotuvlar, pul yechish va tarix |
| `/admin` | Admin: kutayotgan ishlar soni (ariza, kurs, yechish) |
| `/admin/ustozlar` | Ustoz arizalarini tasdiqlash yoki rad etish (holat filtri bilan) |
| `/admin/kurslar` | Kurslarni ko'rib chiqish (mazmunini ko'rish), e'lon qilish yoki sabab bilan qaytarish |
| `/admin/yechishlar` | Pul yechish so'rovlari: to'landi deb belgilash (o'tkazma raqami bilan) yoki rad etish |
| `/admin/buyurtmalar` | Buyurtmalar va pulni qaytarish (refund) |
| `/admin/yonalishlar` | Yo'nalishlar (kategoriyalar) ro'yxati va qo'shish |

## Arxitektura

- **BFF**: brauzer faqat shu sayt bilan gaplashadi; `src/app/api/*` marshrutlari backendga o'tkazadi. Backend manzili (`API_URL`) brauzerga ko'rinmaydi.
- **Tokenlar `httpOnly` cookie'da** (`kh_at`, `kh_rt`): JavaScript ularni o'qiy olmaydi. O'zgartiruvchi so'rovlarda `Origin` tekshiriladi (CSRF).
- **Token yangilash**: [src/proxy.ts](src/proxy.ts). Access token tugasa, sahifa chizilishidan oldin refresh token bilan yangilanadi. Backend refresh tokenni bir marta ishlatishga ruxsat beradi, shuning uchun parallel so'rovlar bitta yangilashni bo'lishadi (testlangan).
- **Keshlash**: ommaviy ma'lumot (`src/lib/data.ts`) `use cache` bilan; foydalanuvchiga bog'liq qismlar `<Suspense>` ichida oqim bilan keladi (`cookies()` o'qiydi).
- **Ustoz paneli**: brauzer `/api/t/*` orqali backendga murojaat qiladi. Bu **cheklangan proksi**: faqat [src/lib/teacher-routes.ts](src/lib/teacher-routes.ts) dagi marshrut va metodlar ruxsat etiladi (admin va boshqa marshrutlar ochilmaydi; `..`, `%2f` kabi segmentlar rad etiladi; testlangan). O'zgartiruvchi so'rovlarda `Origin` tekshiriladi.
- **Admin paneli**: ro'yxatlarni sahifalarning o'zi serverda oladi; o'zgartiruvchi amallar `/api/a/*` orqali ([src/lib/admin-routes.ts](src/lib/admin-routes.ts): faqat ro'yxatdagi POST amallar, testlangan). Admin huquqini har so'rovda backend tekshiradi; admin bo'lmaganlarga `/admin/*` sahifalari mavjud emasdek (404) ko'rinadi. Admin kursni ko'rib chiqishda `/o-qish/[id]` sahifasidan foydalanadi (video ham ijro etiladi, progress yozilmaydi).
- **Video yuklash**: `PUT /api/upload/lesson-video/[lessonId]` so'rov tanasini buferlamasdan backendga oqim sifatida uzatadi (foiz brauzerda XHR bilan). Bu marshrut `proxy.ts` dan chetda, shuning uchun yuklashdan oldin brauzer `/api/session` ni chaqirib tokenni yangilaydi. Hajm va turini backend tekshiradi (ffprobe). **Cheklov:** juda uzoq (taxminan 5 daqiqadan ortiq) yuklashlar Node'ning standart so'rov muddatiga tushishi mumkin; serverga chiqarishda yuklash nginx yoki to'g'ridan-to'g'ri backend/S3 orqali bo'ladi.
- **Video**: `hls.js`; `/video/*` so'rovlari `next.config.ts` rewrite orqali backendga boradi (imzolangan token havolada, segmentlar AES-128 bilan shifrlangan).
- Mavjud bo'lmagan kurs sahifasi oqim rejimida 200 holat bilan «topilmadi» ko'rsatadi va `noindex` belgisini oladi.

## Testlar

```bash
npm test                   # unit (format, redirect himoyasi, telefon)
npm run lint && npm run typecheck
npx playwright test        # haqiqiy Chrome'da brauzer testlari
```

Brauzer testlari haqiqiy backend, baza va frontend bilan ishlaydi. Oldindan: backend `.env` da `DEV_LOGIN=true` (botsiz kirish), backend qurilgan (`npm run build`) va ishlab turibdi, frontend ishlab turibdi (`npm start` yoki `npm run dev`), `ffmpeg` o'rnatilgan. **Har ishga tushirishdan oldin demo ma'lumot qayta tiklanadi** (`dev:seed --reset`, faqat demo telefonlarga tegadi), shuning uchun testlar har safar bir xil holatdan boshlanadi. O'tkazib yuborish: `E2E_SKIP_SEED=1`. Boshqa brauzer: `PW_CHANNEL=msedge`.
Skrinshotlar (ko'rib chiqish uchun): `SHOTS_DIR=<papka> npx playwright test e2e/screenshots.spec.ts`.

## Hali yo'q

Foydalanuvchilarni boshqarish (bloklash), admin uchun statistika/grafiklar, haqiqiy to'lov sahifasi (Payme/Click/Uzum), rus tili, kurs muqovalari, kurs sahifasi uchun dinamik SEO metama'lumotlari, obuna tariflarini sotib olish.
