/**
 * Huquqiy sahifalar uchun NAMUNAVIY matnlar. Kvadrat qavsdagi [...] joylar kompaniya maʼlumotlari yoki
 * biznes qarori bilan toʻldirilishi shart. Eʼlon qilishdan oldin yurist koʻrib chiqishi kerak.
 */
export interface Section {
  title: string;
  body: string[]; // har element — alohida band/paragraf
}

export const LEGAL_UPDATED = "2026-yil 9-dekabr";
export const OPERATOR = "[KOMPANIYA NOMI] ([YaTT/MChJ], STIR: [STIR], manzil: [MANZIL], aloqa: [TELEFON], [EMAIL])";

export const TERMS: Section[] = [
  {
    title: "1. Umumiy qoidalar",
    body: [
      `Ushbu shartlar «KursHub» onlayn platformasi (keyingi oʻrinlarda — Platforma) foydalanuvchilari bilan ${OPERATOR} (keyingi oʻrinlarda — Operator) oʻrtasidagi munosabatlarni tartibga soladi.`,
      "Platformadan foydalanish, tizimga kirish va ro‘yxatdan o‘tish ushbu shartlarga, Maxfiylik siyosatiga va Ommaviy ofertaga rozilik bildirishni anglatadi.",
      "Platforma ustozlar tayyorlagan onlayn kurslarni oʻquvchilarga yetkazadigan vositachi xizmatdir. Kurs mazmuni uchun mualliflik huquqi va mazmunning aniqligi uchun javobgarlik tegishli ustozda.",
    ],
  },
  {
    title: "2. Hisob va kirish",
    body: [
      "Tizimga kirish telefon raqami va Platformaning Telegram boti orqali tasdiqlanadi. Bitta telefon raqamiga bitta hisob ochiladi.",
      "Foydalanuvchi hisobiga kirish imkonini boshqa shaxsga bermaydi va hisobdagi barcha harakatlar uchun oʻzi javob beradi.",
      "Operator shartlarni buzgan, firibgarlik yoki zararli harakatda gumon qilingan hisobni vaqtincha yoki butunlay cheklashi mumkin.",
    ],
  },
  {
    title: "3. Hamyon va toʻlovlar",
    body: [
      "Hozircha toʻlov Operator kartasiga pul oʻtkazish va tizim orqali chek rasmini yuborish yoʻli bilan amalga oshiriladi. Chek Operator tomonidan koʻrib chiqiladi va tasdiqlangach, summa foydalanuvchining Platforma hamyoniga (balansiga) yoziladi. Koʻrib chiqish muddati: [MUDDAT, masalan, ish kunlari davomida 24 soat ichida].",
      "Hamyon balansi soʻmda yuritiladi va faqat Platformadagi kurslar hamda ustoz tariflari uchun toʻlashda ishlatiladi. Balansga foiz hisoblanmaydi.",
      "Chek sohta yoki boshqa shaxsga tegishli boʻlsa, mablagʻ hisobga olinmaydi, hisob cheklanishi mumkin va ushbu holat huquqni muhofaza qiluvchi organlarga xabar qilinishi mumkin.",
      "Hamyondagi ishlatilmagan mablagʻni qaytarish tartibi: [QAROR: masalan, arizaga koʻra, oʻtkazma uchun [FOIZ]% xizmat haqi ushlab, [MUDDAT] ichida oʻsha kartaga qaytariladi].",
    ],
  },
  {
    title: "4. Kurs sotib olish va qaytarish",
    body: [
      "Kurs hamyon balansidan sotib olinganda, toʻlov amalga oshgan zahoti kursga kirish ochiladi. Kursga kirish [MUDDAT: masalan, cheksiz / Platforma faoliyati davomida] amal qiladi.",
      "Toʻlovni qaytarish: kurs sotib olingandan keyin [KUN] kun ichida va kursning [FOIZ]% dan kami koʻrilgan boʻlsa, foydalanuvchi arizasiga koʻra mablagʻ hamyonga qaytariladi, kursga kirish yopiladi va berilgan sertifikat bekor boʻladi.",
      "Ustoz kursni Platformadan olib tashlasa ham, uni allaqachon sotib olgan oʻquvchilarning kirish huquqi saqlanadi.",
    ],
  },
  {
    title: "5. Ustozlar uchun shartlar",
    body: [
      "Ustoz boʻlish uchun ariza topshiriladi va Operator uni koʻrib chiqadi; ariza asoslanmagan holda rad etilishi mumkin emas, lekin Operator qaror qabul qilish huquqini saqlab qoladi.",
      "Har bir sotuvdan Platforma komissiyasi ushlab qolinadi: ustoz tarifiga qarab katalog orqali sotuvda 20%, 12% yoki 8%, ustozning oʻz havolasi orqali sotuvda 10%, 5% yoki 3%. Joriy stavkalar ustoz panelidagi «Tarif» sahifasida koʻrsatiladi; Operator ularni oldindan xabar berib oʻzgartirishi mumkin va oʻzgarish faqat yangi sotuvlarga taalluqli.",
      "Ustozning ulushi qaytarish davri tugaguncha (hozir 14 kun) ushlab turiladi, shundan keyin yechib olinishi mumkin. Eng kam yechish summasi — 100 000 soʻm. Pul ustoz koʻrsatgan rekvizitlarga qoʻlda oʻtkaziladi.",
      "Ustoz kursga yuklagan materiallar (video, matn, fayl, test) uchun mualliflik huquqiga ega ekanini yoki ulardan foydalanish huquqi borligini kafolatlaydi va Platformaga ularni oʻquvchilarga koʻrsatish uchun noeksklyuziv huquq beradi.",
      "Ustoz tarifini sotib olish — hamyondan 30 kunlik toʻlov. Muddat tugagach hisob Start tarifiga qaytadi; qolgan kunlar qaytarilmaydi.",
    ],
  },
  {
    title: "6. Taqiqlangan harakatlar va kontent",
    body: [
      "Taqiqlanadi: qonunga zid, haqoratli, zoʻravonlikka chaqiruvchi yoki boshqalarning mualliflik huquqini buzuvchi materiallarni joylash; kurs materiallarini ruxsatsiz tarqatish yoki koʻpaytirish; Platformaning himoyasini aylanib oʻtish, avtomatlashtirilgan soʻrovlar bilan yuklama berish; sharh va baholarni firibgarlik maqsadida yozish.",
      "Operator qoidabuzar kontentni oldindan ogohlantirmasdan yashirish yoki oʻchirish huquqiga ega.",
    ],
  },
  {
    title: "7. Javobgarlikning chegaralanishi",
    body: [
      "Platforma «mavjud holicha» taqdim etiladi. Operator uzluksiz ishlashni kafolatlamaydi, lekin uzilishlarni kamaytirish choralarini koʻradi.",
      "Operator kurslarning natijasi, ustoz bergan maʼlumotlarning aniqligi yoki foydalanuvchi kutgan daromad/bilimga erishishi uchun javob bermaydi.",
      "Operatorning javobgarligi qonunda ruxsat etilgan doirada foydalanuvchining oxirgi 12 oyda Platformaga toʻlagan summasi bilan cheklanadi.",
    ],
  },
  {
    title: "8. Nizolar va qoʻllaniladigan qonun",
    body: [
      "Ushbu shartlarga Oʻzbekiston Respublikasi qonunlari qoʻllaniladi. Nizolar avvalo muzokaralar yoʻli bilan hal qilinadi (shikoyatni koʻrib chiqish muddati — [KUN] kun), kelishuvga erishilmasa — [SUD NOMI, masalan, Toshkent shahar sudlari] orqali.",
      "Shartlar oʻzgartirilishi mumkin; yangi tahrir Platformada eʼlon qilingan paytdan kuchga kiradi. Oʻzgarishdan keyin Platformadan foydalanishni davom ettirish yangi tahrirga rozilikni bildiradi.",
    ],
  },
];

export const PRIVACY: Section[] = [
  {
    title: "1. Biz qanday maʼlumotlarni yigʻamiz",
    body: [
      "Telefon raqami va Telegram identifikatori (kirishni tasdiqlash uchun); ism (siz kiritgan yoki Telegramdan olingan); kurslar, dars progressi, test natijalari, sharhlar va sertifikatlar.",
      "Moliyaviy maʼlumotlar: hamyon amallari, buyurtmalar, yuborilgan toʻlov cheklari (rasm), ustozlar uchun — pul yechish rekvizitlari va ustoz arizasidagi tanishtiruv matni.",
      "Texnik maʼlumotlar: IP-manzil (xavfsizlik va tezlik cheklovi uchun), qurilma/brauzer turi, xato jurnallari.",
    ],
  },
  {
    title: "2. Maʼlumotlardan nima uchun foydalanamiz",
    body: [
      "Hisobni yuritish, tizimga kirishni tasdiqlash, kurslarni taqdim etish va progressni saqlash; toʻlovlarni tekshirish va hisob-kitob; ustozlarga haq toʻlash; firibgarlik va suiiste'molning oldini olish; xizmat sifatini yaxshilash va texnik nosozliklarni topish; Telegram bot orqali sizga muhim xabarlar (toʻlov tasdigʻi, kurs ochilishi, sertifikat) yuborish.",
      "Maʼlumotlaringiz uchinchi shaxslarga sotilmaydi. Ular faqat qonun talab qilgan hollarda vakolatli organlarga, hamda xizmat koʻrsatuvchi texnik hamkorlarga (hosting, xatolarni kuzatish) zarur doirada beriladi.",
    ],
  },
  {
    title: "3. Sertifikat va sharhlarda ochiladigan maʼlumotlar",
    body: [
      "Sertifikatda ismingiz, kurs nomi, ustoz ismi va berilgan sana koʻrsatiladi; sertifikat kodini bilgan har kim uni tekshira oladi. Telefon raqamingiz ochilmaydi.",
      "Sharhlarda faqat ismingizning birinchi soʻzi koʻrinadi.",
    ],
  },
  {
    title: "4. Cookie fayllar",
    body: [
      "Tizimga kirish uchun zarur sessiya cookie fayllari ishlatiladi (JavaScript ularni oʻqiy olmaydi). Ustozning oʻz havolasi orqali kelsangiz, xaridingiz shu ustozga bogʻlanishi uchun 30 kunlik havola cookie fayli saqlanadi.",
      "Reklama maqsadidagi uchinchi tomon cookie fayllari ishlatilmaydi [TASDIQLANG: agar keyinchalik analitika qoʻshilsa, shu yerda koʻrsating].",
    ],
  },
  {
    title: "5. Saqlash va himoya",
    body: [
      "Maʼlumotlar [SERVER JOYLASHUVI: mamlakat/shahar, hosting provayderi] serverlarida saqlanadi. Kirish tokenlari himoyalangan, parollar ishlatilmaydi, tizimga kirish Telegram orqali tasdiqlanadi.",
      "Maʼlumotlar hisobingiz mavjud boʻlgan davrda va qonun talab qilgan muddat (moliyaviy hujjatlar — [MUDDAT]) davomida saqlanadi.",
    ],
  },
  {
    title: "6. Sizning huquqlaringiz",
    body: [
      "Siz oʻz maʼlumotlaringizni koʻrish va ismingizni profilda tahrirlash, maʼlumotlaringiz haqida maʼlumot olish, ularni tuzatish yoki (qonuniy saqlash majburiyati boʻlmasa) oʻchirishni talab qilish huquqiga egasiz. Buning uchun [EMAIL/TELEFON] ga murojaat qiling; javob muddati — [KUN] kun.",
      "Maʼlumotlarni qayta ishlash Oʻzbekiston Respublikasining shaxsga doir maʼlumotlar toʻgʻrisidagi qonunchiligiga muvofiq amalga oshiriladi.",
    ],
  },
];

export const OFFER: Section[] = [
  {
    title: "1. Oferta predmeti",
    body: [
      `${OPERATOR} (Sotuvchi) ushbu ommaviy oferta orqali Platformada joylashtirilgan raqamli xizmatlarni — onlayn kurslarga kirish huquqini — xarid qilishni istagan har bir shaxsga (Xaridor) taklif qiladi.`,
      "Xaridor Platformada kursni sotib olish tugmasini bosib, shu ofertaning barcha shartlarini toʻliq qabul qilgan hisoblanadi (aksept).",
    ],
  },
  {
    title: "2. Narx va toʻlov tartibi",
    body: [
      "Kurs narxi soʻmda kurs sahifasida koʻrsatiladi va xarid paytida qotiriladi; keyingi narx oʻzgarishi sotib olingan kursga taʼsir qilmaydi.",
      "Toʻlov Xaridorning Platforma hamyonidagi balansidan amalga oshadi. Hamyon balansi Sotuvchi kartasiga oʻtkazma qilib, tizimga chek yuborish va chek tasdiqlanishi orqali toʻldiriladi (Foydalanish shartlari, 3-band).",
      "Toʻlov amalga oshgan paytdan boshlab xizmat koʻrsatilgan hisoblanadi: Xaridorga kursga kirish ochiladi.",
    ],
  },
  {
    title: "3. Xizmatni taqdim etish",
    body: [
      "Kursga kirish Xaridorning hisobi orqali, Platforma saytida beriladi. Kurs materiallari shaxsiy foydalanish uchun; ularni tarqatish, sotish yoki koʻpaytirish taqiqlanadi.",
      "Kurs tugagach, barcha darslar bajarilgan boʻlsa, Xaridorga elektron sertifikat beriladi.",
    ],
  },
  {
    title: "4. Qaytarish",
    body: [
      "Toʻlovni qaytarish shartlari Foydalanish shartlarining 4-bandida belgilangan: [KUN] kun ichida va kursning [FOIZ]% dan kami koʻrilgan boʻlsa — mablagʻ Xaridor hamyoniga qaytariladi.",
      "Sifatsiz xizmat yoki texnik sabab bilan kursga kirish imkoni boʻlmagan hollarda Xaridor [EMAIL/TELEFON] orqali murojaat qiladi; masala [KUN] kun ichida koʻrib chiqiladi.",
    ],
  },
  {
    title: "5. Tomonlarning javobgarligi",
    body: [
      "Sotuvchi Platformaning ishlashi uchun oqilona choralarni koʻradi, lekin uzluksiz ishlashni kafolatlamaydi. Kurs mazmuni uchun mualliflik javobgarligi tegishli ustozda.",
      "Xaridor hisob maʼlumotlarini tashqariga bermaslik va materiallarni qonunga zid ishlatmaslik majburiyatini oladi.",
    ],
  },
  {
    title: "6. Yakuniy qoidalar",
    body: [
      "Oferta Platformada eʼlon qilingan paytdan kuchga kiradi va bekor qilinmaguncha amal qiladi. Sotuvchi ofertani bir tomonlama oʻzgartirishi mumkin; oʻzgarish eʼlon qilingan paytdan yangi xaridlarga taalluqli.",
      "Nizolar Oʻzbekiston Respublikasi qonunchiligi asosida hal qilinadi.",
    ],
  },
];
