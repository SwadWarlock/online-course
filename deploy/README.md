# Serverga chiqarish (production)

Bitta server (Linux, Docker) uchun yo'riqnoma. Tarkib: PostgreSQL, backend (NestJS + ffmpeg), sayt (Next.js), nginx (TLS).

## 1. Tayyorgarlik

- Domen (A yozuv server IP'siga), ochiq 80 va 443 portlar.
- Docker va Docker Compose.
- Telegram bot (BotFather): token va username.
- Server disklari: video (`video` volume) va chek rasmlari (`receipts`) **zaxira nusxasi** bilan.

## 2. Sozlash

```bash
git clone <repo> && cd <repo>
cp deploy/env.prod.example deploy/.env.prod
nano deploy/.env.prod         # barcha kalitlar va rekvizitlarni to'ldiring
```

Kalit yaratish: `openssl rand -base64 48` (JWT_SECRET, VIDEO_TOKEN_SECRET, DB_PASSWORD, webhook kaliti uchun alohida-alohida).

Backend production'da xavfli sozlama bilan ishga **tushmaydi** (qisqa kalit, lokal baza paroli, `DEV_LOGIN`/`MOCK_PAYMENTS` yoqilgan, bot tokeni yo'q va h.k.): sabablar logda chiqadi.

## 3. TLS sertifikat (Let's Encrypt), bir marta

nginx sertifikatsiz ishga tushmaydi, shuning uchun avval sertifikat olinadi:

```bash
sudo mkdir -p /var/www/certbot
# 80-portni vaqtincha certbot egallaydi (nginx hali ishga tushmagan)
sudo certbot certonly --standalone -d kurslar.example.uz
```

Yangilash (cron): `certbot renew --deploy-hook "docker compose -f docker-compose.prod.yml exec nginx nginx -s reload"`.

## 4. Ishga tushirish

```bash
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod up -d --build
docker compose -f docker-compose.prod.yml logs -f backend     # "Telegram bot ishga tushdi (webhook)" ko'rinishi kerak
```

Tartib avtomatik: baza → migratsiyalar (`migrate`, bir martalik) → backend → sayt → nginx.

Tekshirish: `curl https://DOMAIN/health` backendniki emas, saytniki; backend holati: `docker compose ... ps` (healthy).

## 5. Birinchi admin

Foydalanuvchi avval sayt orqali (Telegram bot) kirgan bo'lishi kerak. Keyin:

```bash
docker compose -f docker-compose.prod.yml exec backend node dist/scripts/grant-admin.js "+998 90 123 45 67"
```

## 6. Yangilash

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod up -d --build
```

Migratsiyalar avtomatik qo'llanadi. Backend va sayt qayta ishga tushadi; sessiyalar bazada, shuning uchun foydalanuvchilar tizimdan chiqmaydi.

## 7. Zaxira nusxa (majburiy)

| Nima | Qanday |
|---|---|
| Baza | `docker compose exec -T db pg_dump -U kurshub kurshub \| gzip > backup-$(date +%F).sql.gz` (har kuni, cron) |
| Chek rasmlari | `receipts` volume (moliyaviy dalil: saqlang) |
| Video | `video` volume (yo'qolsa ustozlar qayta yuklashi kerak) |
| Muqovalar | `covers` volume (yo'qolsa ustozlar qayta yuklaydi) |

Zaxirani **boshqa serverga** ko'chiring va tiklashni sinab ko'ring.

## 8. Qanday himoyalangan

- Nginx mijozning haqiqiy IP'sini yozadi (`X-Forwarded-For` ni bekor qiladi); sayt (`TRUST_CLIENT_IP_HEADERS`) va backend (`TRUST_PROXY=2`) shunga ishonadi. Shu sababli bu sozlamalarni nginx **bo'lmagan** muhitda yoqmang: aks holda mijoz soxta IP yubora oladi.
- Tezlik cheklovi: backendda (xotirada, bitta nusxa uchun) va nginx'da (kirish marshrutlari). Bir nechta backend nusxasi kerak bo'lsa, umumiy ombor (Redis) kerak.
- Video segmentlarini nginx beradi (`X-Accel-Redirect`); imzolangan token tekshiruvi baribir backendda.
- Baza tashqariga ochilmagan; konteynerlar root bo'lmagan foydalanuvchi bilan ishlaydi.

## Ma'lum cheklovlar

- Katta video yuklash (taxminan 5 daqiqadan uzoq): Node'ning standart so'rov muddati (`requestTimeout`) tufayli uzilishi mumkin. Sekin ulanishda yuklash to'xtasa, kichikroq fayl yoki tezroq tarmoq kerak. Keyingi ish: bo'laklab (resumable) yuklash.
- Sayt build paytida backendga ulana olmasa, bosh sahifa katalogi birinchi daqiqada bo'sh ko'rinishi mumkin (keyin o'zi yangilanadi).
- ffmpeg video o'tkazishi serverda CPU'ni band qiladi: bir vaqtda bitta video. Ko'p ustoz bo'lsa alohida ishchi serveri kerak.
- Payme/Click/Uzum hali ulanmagan: to'lov karta orqali (hamyon).
- Mavjud bo'lmagan kurs sahifasi `noindex` bilan, lekin HTTP 200 qaytaradi (sahifa oqim bilan yuboriladi): qidiruv tizimlari uchun muammo emas, lekin "soft 404" hisoblanadi.
- `SITE_URL` avtomatik `https://DOMAIN` qilib qo'yiladi (sitemap, canonical, ijtimoiy tarmoq kartochkasi).
