# KursHub — onlayn kurslar platformasi

Biznes reja: [biznes-reja.html](biznes-reja.html) (matn varianti: [biznes-reja.md](biznes-reja.md))

## Tuzilma

- `backend/` — NestJS (TypeScript, ESM) + Prisma + PostgreSQL (port **3000**)
- `frontend/` — Next.js veb-sayt, o'quvchi tomoni (port **3001**); batafsil: [frontend/README.md](frontend/README.md)
- `docker-compose.yml` — lokal PostgreSQL (port **5442**) va Redis (**6390**), faqat `127.0.0.1` ga ochiq

## Hammasini birga ishga tushirish (lokal)

```bash
docker compose up -d
cd backend && cp .env.example .env     # JWT_SECRET, VIDEO_TOKEN_SECRET, TELEGRAM_* ni to'ldiring; DEV_LOGIN=true (faqat lokal)
npm install && npx prisma migrate deploy && npx prisma generate
npm run build && npm run dev:seed      # demo ma'lumot (ffmpeg kerak)
npm run start:dev                      # http://localhost:3000
# yangi terminalda:
cd frontend && cp .env.example .env.local && npm install && npm run dev   # http://localhost:3001
```

`DEV_LOGIN=true` Telegram botsiz kirishga ruxsat beradi (`POST /dev/login`): **faqat ishlab chiqish**; production'da ilova bu bilan ishga tushmaydi.

## Ishga tushirish

```bash
docker compose up -d
cd backend
cp .env.example .env
npm install
npx prisma migrate dev     # jadvallarni yaratadi
npx prisma generate        # Prisma klientini yaratadi
npm run start:dev          # http://localhost:3000/health
npm test                   # unit testlar
npm run test:e2e           # bazaga ulanadigan e2e test
```

## Kirish tizimi (Telegram bot orqali)

SMS ishlatilmaydi. Oqim:
1. Sayt `POST /auth/telegram/request {phone}` → javobda `botLink` (`t.me/<bot>?start=<token>`).
2. Foydalanuvchi botga o'tadi, «Raqamni yuborish» tugmasini bosadi (bot kontakt egasi va saytdagi raqam mosligini tekshiradi) → bot 6 xonali kod yuboradi. Telegrami allaqachon ulangan foydalanuvchiga kod darhol keladi.
3. Sayt `POST /auth/telegram/verify {phone, code}` → `accessToken` (15 daqiqa) + `refreshToken`.
4. `POST /auth/refresh`, `POST /auth/logout`, `GET /me` (Bearer token).

Kod 5 daqiqa amal qiladi, 5 urinish, bir martalik. Botni yoqish uchun `backend/.env` ga `TELEGRAM_BOT_TOKEN` (BotFather) va `TELEGRAM_BOT_USERNAME` yozing, `JWT_SECRET` kamida 32 bayt bo'lsin.

## Ustozlar

- `POST /teachers/apply {name?, bio}` — o'quvchi ustozlikka ariza beradi (`PENDING`). Rad etilgan ariza qayta topshiriladi.
- `GET /teachers/me` — o'z arizasi/profili (holat, tarif, referral kod, rad sababi).
- Admin: `GET /admin/teachers?status=PENDING`, `POST /admin/teachers/:userId/approve`, `POST /admin/teachers/:userId/reject {reason?}`. Tasdiqlanganda rol `TEACHER` bo'ladi, ustozning ledger hisobi ochiladi, ustozga botdan xabar boradi.
- Birinchi adminni belgilash: `npm run admin:grant -- "+998 90 123 45 67"` (foydalanuvchi avval bot orqali kirgan bo'lishi kerak).

Ruxsatlar `@nestjs/authorization` bilan: e'lon qilinmagan marshrut standart holatda yopiq (403).

## Kurslar

Holatlar: `DRAFT` → `IN_REVIEW` → `PUBLISHED` → `ARCHIVED`. Ko'rib chiqish paytida kontent tahrirlanmaydi (409).

**Ustoz** (rol `TEACHER`; boshqaning kursi 404 qaytaradi):
- `POST /courses`, `GET /courses/mine`, `GET /courses/:id`, `PATCH /courses/:id`
- `POST /courses/:id/submit` (tavsif ≥ 50 belgi va kamida 1 ta darsi bor modul kerak, aks holda 422), `POST /courses/:id/archive`
- Modullar: `POST /courses/:id/modules`, `PUT /courses/:id/modules/order`, `PATCH|DELETE /modules/:id`
- Darslar: `POST /modules/:id/lessons`, `PUT /modules/:id/lessons/order`, `PATCH|DELETE /lessons/:id`
- Narx butun so'mda (10 000 … 100 000 000).
- Muqova: `PUT /courses/:id/cover` (so'rov tanasi to'g'ridan-to'g'ri rasm: JPEG/PNG/WebP, ≤ 2 MB; tur fayl mazmuniga qarab aniqlanadi), `DELETE /courses/:id/cover`. Fayl nomi mazmun xeshi; ommaviy `GET /media/covers/:fayl` (o'zgarmas, uzoq keshlanadi). Papka: `COVERS_DIR`.

**Admin:** `GET /admin/courses?status=IN_REVIEW`, `POST /admin/courses/:id/publish`, `POST /admin/courses/:id/reject {reason}`, `POST /admin/categories`. Ustozga natija haqida botdan xabar boradi.

**Ommaviy katalog** (tokensiz): `GET /catalog/categories`, `GET /catalog/courses?q=&category=&limit=&cursor=`, `GET /catalog/courses/:slug`. Dars matni va video bu yerda berilmaydi.

## Hamyon (karta orqali to'lov)

Hozircha to'lov kartaga o'tkazma: o'quvchi `GET /wallet/info` dagi rekvizitlarga pul tashlab, chek rasmini yuboradi (`POST /wallet/topups?amount=`, tana — rasm, ≤ 5 MB, bir xil chek ikki marta qabul qilinmaydi). Admin `/admin/tolovlar` da ko'rib tasdiqlaydi (`POST /admin/topups/:id/approve|reject`): summa ledgerga yoziladi va balansga tushadi. Kurs `provider: BALANCE` bilan balansdan sotib olinadi (yetmasa 402 va yetishmagan summa). Rekvizitlar: `PAYMENT_CARD_NUMBER/HOLDER/BANK/NOTE`, cheklar: `RECEIPTS_DIR` (zaxira nusxasi majburiy).

## Sotuv va to'lov

- `POST /orders {courseId, provider, ref?}` — buyurtma (narx va komissiya shu paytda qotiriladi; `ref` ustozning referral kodi). Javobda `checkout`.
- `GET /orders/mine`, `GET /orders/:id`, `GET /my/courses`, `GET /learn/courses/:courseId` (faqat yozilgan o'quvchi, kurs ustozi yoki admin).
- `POST /payments/mock/:orderId/pay` — **soxta to'lov**, faqat `MOCK_PAYMENTS=true` va `NODE_ENV!=production` da ishlaydi.
- `PaymentsService.settle()` — barcha provayderlar (Payme/Click/Uzum) shu bitta idempotent funksiyani chaqiradi: holat → PAID, yozilish va ledger bitta DB tranzaksiyasida.
- `POST /admin/orders/:id/refund` — holat REFUNDED, ledgerga teskari yozuvlar, kirish yopiladi (pulni to'lov tizimi orqali qaytarish alohida).

Komissiya: Start 20% (o'z havolasi 10%), Pro 12% (5%), Business 8% (3%); obuna muddati tugagan ustoz Start hisoblanadi.

## Dars progressi

- `PUT /learn/lessons/:lessonId/progress {watchedSec, completed?}` — video davomida davriy yuboriladi, matnli darsda `completed: true`.
- Ko'rilgan soniya faqat oshadi (kechikkan so'rov pastroq qiymat yozmaydi); davomiyligi ma'lum darsda 90% ko'rilsa dars tugatilgan hisoblanadi; barcha darslar tugasa kurs `completedAt` oladi.
- `GET /learn/courses/:id` har dars va kurs uchun progressni, `GET /my/courses` foizni qaytaradi.

## Ustoz tariflari (obuna)

- `GET /plans` (ommaviy) — tariflar jadvali: Start 0, Pro 199 000, Business 499 000 so'm/oy va komissiya stavkalari.
- `GET /teachers/me/subscription`, `POST /teachers/me/subscription {plan: PRO|BUSINESS}` — hamyondan 30 kunlik obuna. Shu tarif qayta olinsa muddat oxiridan uzayadi; yuqoriroq tarifga o'tilsa darhol boshlanadi (qolgan kunlar qaytarilmaydi); pastroq tarifga joriysi tugaguncha o'tib bo'lmaydi (409). Mablag' yetmasa 402 va yetmayotgan summa.
- Jurnal: `SUBSCRIPTION` tranzaksiyasi (hamyon → platforma daromadi). Muddati tugagan ustoz avtomatik Start hisoblanadi.
- Ustoz o'z havolasi: `/kurslar/<slug>?ref=<kod>` — shu orqali kelgan xarid kamaytirilgan komissiya bilan yoziladi (kod cookie'da 30 kun).

## Sharhlar va reyting

- `PUT /my/reviews/:courseId {rating 1–5, comment?}` (faqat kursga yozilgan o'quvchi, bitta kursga bitta sharh), `GET|DELETE /my/reviews/:courseId`.
- Ommaviy: `GET /catalog/courses/:slug/reviews` (faqat ismning birinchi so'zi ko'rinadi); katalog va kurs javobida `rating {average, count}`.
- Admin: `GET /admin/reviews?hidden=`, `POST /admin/reviews/:id/hide|unhide` — yashirilgan sharh ko'rinmaydi va reytingga kirmaydi.

## Dars turlari

- **VIDEO**, **TEXT**, **FILE** (PDF, DOCX, XLSX, PPTX, ZIP, PNG, JPG ≤ 50 MB; tur fayl MAZMUNIGA qarab tekshiriladi, faqat yuklab olinadi) va **QUIZ** (savollar, o'tish foizi; to'g'ri javoblar faqat serverda, o'tmaguncha ochilmaydi; o'tilsa dars tugaydi).
- `PUT /lessons/:id/file?name=`, `DELETE /lessons/:id/file`, `GET|PUT /lessons/:id/quiz`; o'quvchi: `GET /learn/lessons/:id/file`, `GET /learn/lessons/:id/quiz`, `POST /learn/lessons/:id/quiz/attempts`. Papka: `LESSON_FILES_DIR`.

## Sertifikat

- Kursning barcha darslari tugagach avtomatik beriladi (`GET /my/certificates`). Ommaviy tekshirish: `GET /certificates/:code` (kod `K7M2-9QXA-R4TD`); sayt: `/sertifikat/<kod>` (chop etish/PDF, ijtimoiy tarmoq rasmi). To'lov qaytarilsa sertifikat ham bekor bo'ladi.

## Profil

- `PATCH /me {name}` (ism; sertifikatlarda ham yangilanadi), `PATCH /teachers/me {bio}` (tasdiqlangan ustoz). Sayt: `/profil`.

## Huquqiy sahifalar va qo'llanma

- `/shartlar`, `/maxfiylik`, `/oferta` — **namunaviy** matnlar (`frontend/src/lib/legal.ts`). Sariq `[QAVS]` joylar kompaniya ma'lumotlari/biznes qarori bilan to'ldirilishi va e'londan oldin yurist ko'rib chiqishi shart. `/ustozlar-uchun` — ustozlar uchun qo'llanma.
- Xabar matnlari: sayt interfeysi — `frontend/src/lib/uz.ts`, backend xato xabarlari — `backend/src/common/messages.ts` (testlar matnni kodga yozib yuborishni taqiqlaydi).

## Ustoz daromadi va pul yechish (payout)

- `GET /teachers/me/earnings` — `balance` (jami), `onHold` (ushlab turilgan), `reserved` (so'ralgan), `available` (yechish mumkin).
- Sotuvdan keyin ustoz ulushi `PAYOUT_HOLD_DAYS` (standart 14) kun ushlab turiladi: bu qaytarish davri. Eng kam yechish `PAYOUT_MIN_AMOUNT` (standart 100 000 so'm).
- `POST /payouts {amount, destination}`, `GET /payouts/mine`. Parallel so'rovlar ustoz hisobi qatori bloklanishi bilan ketma-ket bajariladi, shuning uchun qoldiqdan oshib bo'lmaydi.
- Admin: `GET /admin/payouts`, `POST /admin/payouts/:id/pay {externalRef?}` (pulni qo'lda o'tkazgach; ledgerga yoziladi), `POST /admin/payouts/:id/reject {reason}`.
- To'lash paytida qoldiq so'rovdan keyingi qaytarishlar sabab yetmasa, to'lov rad etiladi (409) va so'rov saqlanadi.

## Avtomatik tozalash

Har soatda: `ORDER_EXPIRY_HOURS` (24) dan eski `PENDING` buyurtmalar `FAILED` bo'ladi; muddati o'tganiga 1 kun bo'lgan Telegram kirish urinishlari o'chiriladi.

## Video (o'z xizmatimiz)

Tashqi video xizmatsiz, o'zimizning serverda: yuklash → tekshirish → HLS → shifrlash → imzolangan ijro. Talab: **ffmpeg** va **ffprobe** (PATH da yoki `FFMPEG_PATH` / `FFPROBE_PATH`).

**Ustoz** (rol `TEACHER`, faqat o'z kursi):
- `PUT /lessons/:id/video` — tanasi to'g'ridan-to'g'ri fayl (`Content-Type: application/octet-stream`), oqim sifatida qabul qilinadi (xotiraga yig'ilmaydi). Javob 202. Asl fayl `ffprobe` bilan tekshiriladi (Content-Type ga ishonilmaydi), `VIDEO_MAX_UPLOAD_MB` va `VIDEO_MAX_DURATION_MIN` dan oshsa rad etiladi.
- **Bo'laklab (davom ettiriladigan) yuklash** — sayt shundan foydalanadi: `POST /lessons/:id/video/uploads {size, fileName}` → `{uploadId, chunkSize}`; har bo'lak `PUT .../uploads/:uploadId?offset=N` (tana — xom baytlar; `offset` serverdagi `received` ga teng bo'lishi shart, aks holda 409 va haqiqiy `received` qaytadi); `GET .../uploads/:uploadId` — qabul qilingan bayt (davom etish uchun); `POST .../:uploadId/complete` — tekshirish va navbatga qo'yish (202); `DELETE` — bekor qilish. Tashlab ketilgan sessiyalar 24 soatdan keyin tozalanadi. Bo'lak hajmi 8 MB.
- `GET /lessons/:id/video` — holat: `UPLOADED` → `PROCESSING` → `READY` / `FAILED` (navbatda turgan bo'lsa `queueAhead`). `DELETE /lessons/:id/video`. Qayta yuklash eskisini almashtiradi va fayllarini o'chiradi.
- Fonda 360p/720p (`VIDEO_RENDITIONS`, asl balandlikdan oshmaydi) HLS ga o'tkaziladi, segmentlar **AES-128** bilan shifrlanadi. Navbat bazada saqlanadi (server qayta ishga tushsa davom etadi); bir vaqtda `VIDEO_CONCURRENCY` ta video (standart 1), ish davomida har daqiqa «tirik» belgisi yoziladi.
- Kursni ko'rib chiqishga yuborishda har bir video darsda tayyor (`READY`) video bo'lishi shart.

**O'quvchi:** `GET /learn/lessons/:lessonId/video` → `{playlistUrl, expiresAt}`. Ruxsat: sotib olgan, kurs ustozi, admin yoki e'lon qilingan kursdagi bepul ko'rish darsi. Havola `VIDEO_TOKEN_TTL_MIN` (360) daqiqa amal qiladi. Pleyer (hls.js / Safari) `playlistUrl` ni ochadi; pleylistlar, segmentlar va kalit shu token bilan olinadi (`/video/:id/hls/*`, `/video/:id/key`).

**Xavfsizlik:** token HMAC bilan imzolangan va bitta videoga bog'langan; kalit va asl fayl ommaviy papkada emas; faqat `.m3u8`/`.ts` nomlari ruxsat etiladi (yo'l bosib o'tishdan himoya); kalit `no-store`. Bu havolani ulashib ko'rishdan va oddiy yuklab olishdan himoya qiladi; ekran yozib olishdan faqat DRM himoya qiladi (keyinroq).

**Qo'lda sinash:** `NODE_ENV` production bo'lmaganda `http://localhost:3000/dev/player` sahifasi: `accessToken` va `lessonId` ni kiriting.

**Serverga chiqarganda** (rejada): fayllar S3-mos saqlashga (`VideoStorage` almashtiriladi), segmentlarni nginx/CDN beradi (hozir Node), ffmpeg alohida ishchi jarayonda, CORS ruxsat etilgan originlar bilan.

## Lokal sinov (demo ma'lumot)

Faqat ishlab chiqish uchun (production'da ishlamaydi). Oldin `npm run build` (yoki `npm run start:dev` ishlab turgan bo'lsin) va `docker compose up -d`.

- `npm run dev:seed` — demo ustoz (`+998901000001`), demo o'quvchi (`+998901000002`, kursni sotib olgan), ustozlikka nomzod (`+998901000003`), e'lon qilingan kurs «Demo: Python asoslari» (2 ta video haqiqiy ffmpeg konveyeridan o'tadi) va bitta sotuv. Oxirida tokenlar va dars ID lari chiqadi. Qo'shimcha demo foydalanuvchilar: arizasiz o'quvchi (`+998901000004`), demo admin (`+998901000005`), kutilayotgan ikki ariza (`+998901000006`, `+998901000007`); demo sotuv 20 kun oldin bo'lgan deb belgilanadi (ustoz pul yechish so'ray oladi). Qayta ishga tushirsa mavjudini o'zgartirmaydi; `npm run dev:seed -- --reset` o'chirib qaytadan yaratadi: demo foydalanuvchilar va **demo ustozning kurslari** bilan bog'liq hamma narsa (boshqa foydalanuvchilarning shu kurslarga yozilishi ham) o'chadi. Faqat `DEV_LOGIN=true` bilan ishlaydi.
- `npm run dev:token -- "+998901000002"` — istalgan foydalanuvchi uchun yangi kirish tokeni (15 daqiqa).
- Video ko'rish: `http://localhost:3000/dev/player` (token va dars ID).
- Admin ko'rinishi: o'zingizning ADMIN tokeningiz bilan `GET /admin/teachers?status=PENDING` da demo nomzod ko'rinadi.

## Yo'l xaritasi

**Hozirgi bosqich:** tayyor: hamyon (karta orqali), production tayyorgarligi, SEO, muqovalar, ustoz tariflari, o'z havola, sharhlar/reyting, fayl va test darslari, sertifikat, profil, bo'laklab video yuklash, video navbati, Redis'da tezlik cheklovi, huquqiy sahifalar (namunaviy). Til: faqat o'zbekcha.

**Serverga chiqargandan keyin:**
- Haqiqiy server sinovi (nginx, TLS, domen, Telegram webhook)
- Zaxira nusxa avtomatlashtirilishi (baza, cheklar, video, fayllar)
- Xatolarni kuzatish: `npx @nestjs/observe link` (brauzerda tasdiqlash kerak)

**Oxirgi rejalar** (aytilganda boshlanadi):
- Payme / Click / Uzum ulanishi (hujjatlar topshirilgan, ko'rib chiqilmoqda)

**Qolgan g'oyalar:** e'londan keyin tahrirni ko'rib chiqish (narx/mazmun o'zgarishi); katalogni reyting bo'yicha saralash; ustozning ommaviy profil sahifasi; to'lov cheklari uchun Telegram orqali admin xabarlari.

## Ma'lumotlar modeli (`backend/prisma/schema.prisma`)

Foydalanuvchi/ustoz profili → kurs → modul → dars; buyurtma va to'lov; **ikki yozuvli ledger** (komissiya va ustoz balansi); pul yechish; obuna tariflari.
Pul summalari so'mda (`BigInt`), komissiya basis points (bps) da: 2000 = 20%.

## Komissiya hisobi

`backend/src/billing/` — tarif stavkalari (`plans.ts`) va sotuvni taqsimlash (`sale-split.ts`). Jurnal yig'indisi doim 0 bo'lishi testlarda tekshiriladi.
