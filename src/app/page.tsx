"use client";

import styles from "./landing.module.css";
import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChartNoAxesCombined,
  ChevronDown,
  CirclePlay,
  FileSpreadsheet,
  ShoppingBag,
  Store,
} from "lucide-react";
import { LangSwitch, useT } from "@/lib/i18n";
import { Logo } from "@/components/ui";
import { DemoShop } from "@/components/demo-shop";

const signup = "/login?mode=register";
const primary =
  "inline-flex items-center justify-center gap-3 rounded-full bg-[#123d32] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#23634e]";
const heading = "text-3xl font-semibold tracking-[-.045em] sm:text-5xl";

export default function Landing() {
  const { lang, t } = useT();
  const [tab, setTab] = useState(0);
  const ky = lang === "ky";
  const features = ky ? "Мүмкүнчүлүктөр" : "Возможности";
  const price = ky ? "Баасы" : "Стоимость";
  const faq = ky ? "Суроолор" : "Вопросы";
  const start = t("shops.create");
  const questions = ky
    ? [
        [
          "Демону катталбай колдонсом болобу?",
          "Ооба. Витринадан товар тандап, кассада сатууну ырастаңыз. Баракты жаңыртканда демо баштапкы абалына келет.",
        ],
        [
          "Кардарлар товарлардын санын көрөбү?",
          "Кардарлар товар бар же жок экенин гана көрүшөт. Сатып алуу баасы жана пайда көрсөтүлбөйт.",
        ],
        [
          "Сатуучуга өзүнчө кирүү укугун берсем болобу?",
          "Ооба. Кызматкер товарлардын келишин жана сатылышын каттайт, буйрутмаларды иштетет. Бааларды ээси гана өзгөртөт.",
        ],
      ]
    : [
        [
          "Можно попробовать без регистрации?",
          "Да. Выберите товар на демо-витрине и подтвердите продажу на кассе. При обновлении страницы демо вернётся в исходное состояние.",
        ],
        [
          "Покупатели увидят остатки и себестоимость?",
          "На витрине видно только наличие товара. Количество, закупочные цены и прибыль остаются внутри магазина.",
        ],
        [
          "Можно дать продавцу отдельный доступ?",
          "Да. Сотрудник сможет записывать поступления и продажи, обрабатывать заказы. Менять цены может только владелец.",
        ],
      ];
  return (
    <div className="min-h-screen bg-[#fbf5e7] text-[#123d32] [&_button:enabled]:cursor-pointer">
      <header className="mx-auto flex max-w-[1240px] items-center justify-between gap-3 px-4 py-5 sm:px-8">
        <Logo className="text-3xl tracking-[-.06em] [&_svg]:size-9" />
        <nav className="hidden items-center gap-8 text-sm font-medium lg:flex">
          <a href="#features">{features}</a>
          <a href="#migration">Excel</a>
          <a href="#price">{price}</a>
          <a href="#faq">{faq}</a>
        </nav>
        <div className="flex items-center gap-2 sm:gap-4">
          <LangSwitch className="!rounded-full" />
          <Link
            href="/login"
            className="rounded-full border border-[#cad8cf] bg-white px-4 py-2.5 text-sm font-semibold hover:bg-emerald-50"
          >
            {ky ? "Кирүү" : "Войти"}
          </Link>
        </div>
      </header>
      <main>
        <div className={styles.hero}>
          <div className="mx-auto grid max-w-[1240px] gap-10 px-5 sm:px-8 lg:grid-cols-[1.12fr_1fr] lg:gap-14">
            <div className={styles.intro}>
              <p className="mb-5 flex items-center gap-3 text-xs font-semibold tracking-[.1em] text-[#22634f] uppercase">
                <span aria-hidden="true" className={styles.sun} />
                {ky ? "Кыргызстандагы дүкөндөр үчүн" : "Для магазинов Кыргызстана"}
              </p>
              <h1 className={styles.title}>
                {ky ? "Сатуу, кампа жана" : "Продажи, склад и"}
                <span>онлайн-витрина</span>
                {ky ? "бир жерде" : "в одном месте"}
              </h1>
              <p className="mt-6 max-w-lg text-base leading-relaxed text-[#52665e] sm:text-lg">
                {ky
                  ? "Archa ар бир сатуудан кийин калдыкты жана пайданы эсептейт. Кардарлар шилтеме аркылуу товар тандап, буйрутма беришет."
                  : "Archa считает остатки и прибыль после каждой продажи. Покупатели выбирают товары по ссылке и оформляют заказ в каталоге."}
              </p>
              <div className="mt-7 flex flex-wrap gap-3 max-sm:[&_a]:px-3 max-sm:[&_a]:gap-1 max-sm:[&_a]:text-xs">
                <Link href={signup} className={primary}>
                  {start}
                  <ArrowRight size={18} />
                </Link>
                <a
                  href="#demo"
                  onClick={() => setTab(1)}
                  className="inline-flex items-center gap-2 rounded-full border border-[#c9d8ce] bg-white px-5 py-3.5 text-sm font-semibold hover:bg-emerald-50"
                >
                  <CirclePlay size={19} />
                  {ky ? "Демону көрүү" : "Открыть демо"}
                </a>
              </div>
              <p className="mt-4 text-sm text-[#596e64]">
                {ky
                  ? "Демону катталбай колдонуп көрүңүз"
                  : "Демо-магазин доступен без регистрации"}
              </p>
            </div>
            <DemoShop tab={tab} onTab={setTab} />
          </div>
        </div>
        <section id="features" className="bg-[#0a352d] text-white">
          <div className="mx-auto max-w-[1240px] px-5 py-14 sm:px-8 sm:py-20">
            <h2 className={heading}>
              {ky ? "Буйрутмадан кирешеге чейин" : "От заказа до отчёта"}
            </h2>
            <div className="mt-10 grid gap-10 md:grid-cols-3">
              {[Store, ShoppingBag, ChartNoAxesCombined].map((Icon, i) => (
                <a
                  key={i}
                  href="#demo"
                  onClick={() => setTab(2 - i)}
                  className="group border-t border-white/20 pt-6"
                >
                  <Icon className="mb-6 text-[#ffb569]" size={30} />
                  <h3 className="flex items-center gap-3 text-xl font-semibold">
                    {["Онлайн-витрина", "Касса", ky ? "Отчёттор" : "Отчёты"][i]}
                    <ArrowRight
                      className="transition group-hover:translate-x-1"
                      size={18}
                    />
                  </h3>
                  <p className="mt-3 leading-relaxed text-[#cbddd6]">
                    {
                      (ky
                        ? [
                            "Сүрөттөрү жана өлчөмдөрү бар каталогду бөлүшүңүз. WhatsApp же Telegram аркылуу буйрутма алыңыз.",
                            "Сатууну каттаңыз. Archa кампадагы калдыкты автоматтык түрдө жаңылайт.",
                            "Ай сайын түшкөн акча менен пайданы салыштырыңыз. Баа өзгөрсө да мурунку сатуулар сакталат.",
                          ]
                        : [
                            "Поделитесь каталогом с фото и размерами. Принимайте заказы через WhatsApp или Telegram.",
                            "Запишите продажу со скидкой или без неё. Archa сразу спишет товар со склада.",
                            "Сравните выручку и прибыль по месяцам. Новые цены не изменят прошлые продажи.",
                          ])[i]
                    }
                  </p>
                </a>
              ))}
            </div>
          </div>
        </section>
        <div className="mx-auto max-w-[1240px] px-4 py-16 sm:px-8 sm:py-24">
          <section
            id="migration"
            className="grid items-center gap-6 rounded-3xl bg-[#ede7d5] p-7 sm:p-12 md:grid-cols-2"
          >
            <div>
              <FileSpreadsheet size={34} className="mb-5" />
              <h2 className={heading}>
                {ky ? "Excel файлынан көчүрүү" : "Переход из Excel"}
              </h2>
            </div>
            <p className="leading-relaxed">
              {ky
                ? "«Товары», «Поступления» жана «Продажи» барактарын даярдаңыз. Дүкөндүн жөндөөлөрүнөн Excel файлын жүктөп, жыйынтыгын текшериңиз."
                : "Подготовьте файл с листами «Товары», «Поступления» и «Продажи». Загрузите его в настройках магазина и проверьте результат импорта."}
            </p>
          </section>
          <section
            id="price"
            className="grid gap-6 border-b border-[#d4dfd7] py-16 md:grid-cols-2"
          >
            <h2 className={heading}>{price}</h2>
            <div>
              <h3 className="text-xl font-semibold">
                {ky ? "Демо акысыз" : "Демо бесплатно"}
              </h3>
              <p className="my-4 leading-relaxed text-[#52665e]">
                {ky
                  ? "Дүкөндү туташтыруу баасын Archa командасынан тактаңыз."
                  : "Стоимость подключения магазина уточните у команды Archa."}
              </p>
              <Link href={signup} className={primary}>
                {start}
                <ArrowRight size={16} />
              </Link>
            </div>
          </section>
          <section id="faq" className="grid gap-6 pt-16 md:grid-cols-2">
            <h2 className={heading}>
              {ky ? "Көп берилген суроолор" : "Частые вопросы"}
            </h2>
            <div>
              {questions.map(([q, a]) => (
                <details
                  key={q}
                  className="group border-b border-[#d4dfd7] py-5 first:pt-0"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">
                    {q}
                    <ChevronDown
                      size={18}
                      className="shrink-0 group-open:rotate-180"
                    />
                  </summary>
                  <p className="mt-3 leading-relaxed text-[#52665e]">{a}</p>
                </details>
              ))}
            </div>
          </section>
        </div>
      </main>
      <footer className="mx-auto flex max-w-[1240px] items-center justify-between px-5 py-8 sm:px-8">
        <Logo />
        <Link
          href={signup}
          className="inline-flex items-center gap-2 font-semibold"
        >
          {start}
          <ArrowRight size={16} />
        </Link>
      </footer>
    </div>
  );
}
