import type { Metadata } from "next";
import Link from "next/link";
import { btnPrimary, card, container } from "@/lib/ui";
import { t } from "@/lib/uz";

export const metadata: Metadata = {
  title: t.teacherGuide.title,
  description: "KursHub'da ustoz boʻlish, kurs tayyorlash, video yuklash, narx belgilash va daromad olish boʻyicha qoʻllanma.",
  alternates: { canonical: "/ustozlar-uchun" },
};

const STEPS = [
  { title: "Ariza yuboring", text: "Telegram orqali tizimga kiring, «Ustoz boʻling» sahifasida oʻzingiz haqingizda yozing (soha, tajriba, nima oʻrgatasiz). Ariza odatda bir necha kun ichida koʻrib chiqiladi; natija Telegram botga keladi." },
  { title: "Kursni yarating", text: "Ustoz panelida «Yangi kurs»: nom (kamida 5 belgi), tavsif (nashr uchun kamida 50 belgi), narx (10 000 dan 100 000 000 soʻmgacha) va yoʻnalishni kiriting. Muqova rasmini yuklang." },
  { title: "Dastur tuzing", text: "Kursni modullarga, modullarni darslarga boʻling. Dars turlari: video, matn, fayl (PDF, DOCX, XLSX, PPTX, ZIP, rasm — 50 MB gacha) va test (savollar, oʻtish foizi). Tartibni ↑ ↓ tugmalari bilan oʻzgartirasiz." },
  { title: "Videolarni yuklang", text: "Har bir video darsga fayl yuklang. Tizim videoni avtomatik 360p va 720p ga oʻtkazadi va himoyalaydi — bir necha daqiqa kutish kerak. Tayyor boʻlmagan video bilan kursni yuborib boʻlmaydi." },
  { title: "Koʻrib chiqishga yuboring", text: "Hammasi tayyor boʻlgach «Koʻrib chiqishga yuborish» tugmasini bosing. Tekshiruv paytida kursni tahrirlab boʻlmaydi. Tasdiqlansa kurs katalogda paydo boʻladi; qaytarilsa sababi yoziladi va tahrirlab qayta yuborasiz." },
  { title: "Sotuvni boshlang", text: "Oʻz havolangizni (kurs tahrirlash sahifasida) Telegram, Instagram va boshqa kanallarda ulashing: shu havola orqali kelgan xaridlarda komissiya kamroq. Sotuvlar va daromad «Daromad» bandida koʻrinadi." },
];

const VIDEO_TIPS = [
  "Format: MP4 (H.264 video, AAC ovoz) eng ishonchli. Boshqa keng tarqalgan formatlar ham oʻtadi.",
  "Ruxsat: 1280×720 (HD) yoki 1920×1080. Gorizontal (16:9) tavsiya etiladi; telefonda tik videodan ehtiyot boʻling.",
  "Ovoz sifati rasmdan muhimroq: tashqi mikrofon yoki gulxan quloqchinning mikrofoni, shovqinsiz xona.",
  "Bitta dars — bitta mavzu, odatda 5–15 daqiqa. Uzun maʼruzani boʻlaklarga boʻling: oʻquvchi progressi aniq koʻrinadi.",
  "Cheklov: bitta video 2 GB gacha va 240 daqiqagacha. Yuklash paytida sahifani yopmang.",
  "Birinchi darsni «Bepul koʻrish» deb belgilang: xaridor kursni sotib olishdan oldin sizning uslubingizni koʻradi.",
];

const MONEY = [
  "Komissiya tarifga bogʻliq: Start — katalog orqali 20% (oʻz havolangiz orqali 10%), Pro — 12% (5%), Business — 8% (3%).",
  "Ulushingiz qaytarish davri (14 kun) tugagach «yechish mumkin» boʻladi; eng kam yechish summasi 100 000 soʻm.",
  "Pro (199 000 soʻm) va Business (499 000 soʻm) tariflari hamyondan 30 kunga olinadi. Taxminiy qoida: oyiga ~8 mln soʻmdan koʻp sotsangiz, Pro foydali.",
  "Pul yechish uchun ustoz panelida kartani kiritasiz; toʻlov qoʻlda amalga oshiriladi va Telegram botga xabar keladi.",
];

const RULES = [
  "Faqat oʻzingiz yaratgan yoki ishlatish huquqingiz boʻlgan materiallarni yuklang.",
  "Aldamchi va‘da bermang («1 haftada millioner»): sharhlar va reyting ochiq, shikoyat boʻlsa kurs yashiriladi.",
  "Taqiqlangan kontent (qonunga zid, haqoratli, boshqalarning mualliflik huquqini buzuvchi) topilsa, kurs olib tashlanadi va hisob cheklanishi mumkin.",
  "Sotilgan kursni keyinchalik tahrirlash mumkin; narx oʻzgarishi faqat yangi xaridlarga taʼsir qiladi.",
];

export default function TeacherGuidePage() {
  return (
    <div className={`${container} max-w-3xl space-y-10 py-10`}>
      <header className="space-y-3">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{t.teacherGuide.title}</h1>
        <p className="text-lg text-muted">{t.teacherGuide.intro}</p>
        <Link href="/ustoz" className={btnPrimary}>
          {t.nav.becomeTeacher}
        </Link>
      </header>

      <section className="space-y-4" aria-labelledby="steps">
        <h2 id="steps" className="text-2xl font-extrabold">
          6 qadamda kurs
        </h2>
        <ol className="space-y-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className={`${card} flex gap-4 p-5`}>
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-brand-ink font-bold">
                {i + 1}
              </span>
              <div className="space-y-1">
                <h3 className="font-bold">{s.title}</h3>
                <p className="leading-7 text-muted">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <List id="video" title="Video qanday boʻlishi kerak" items={VIDEO_TIPS} />
      <List id="money" title="Daromad va pul yechish" items={MONEY} />
      <List id="rules" title="Qoidalar" items={RULES} />

      <p className="text-muted">
        Savollaringiz boʻlsa, Telegram botimiz orqali yozing. Shartlar:{" "}
        <Link href="/shartlar" className="text-brand underline">
          {t.legal.terms}
        </Link>
        .
      </p>
    </div>
  );
}

function List({ id, title, items }: { id: string; title: string; items: string[] }) {
  return (
    <section className="space-y-3" aria-labelledby={id}>
      <h2 id={id} className="text-2xl font-extrabold">
        {title}
      </h2>
      <ul className={`${card} list-inside list-disc space-y-2 p-5 leading-7`}>
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </section>
  );
}
