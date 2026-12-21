"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "ru" | "ky";

const ru = {
  "app.tagline": "Учёт товаров и онлайн-каталог для вашего магазина",
  "app.sub": "Поступления, продажи, остатки и прибыль по месяцам — без формул и ошибок в Excel. Плюс красивый каталог, из которого клиенты заказывают в WhatsApp или Telegram.",
  "app.f1": "Остатки и прибыль считаются сами",
  "app.f2": "Цены фиксируются в каждой продаже — старые месяцы не «плывут»",
  "app.f3": "Каталог с фото и корзиной для клиентов",
  "app.f4": "Сотрудники с ограниченным доступом",
  "app.start": "Начать бесплатно",

  "nav.dashboard": "Главная", "nav.products": "Товары", "nav.purchases": "Поступления", "nav.sales": "Продажи",
  "nav.orders": "Заказы", "nav.reports": "Отчёты", "nav.settings": "Настройки", "nav.catalog": "Каталог",
  "nav.shops": "Мои магазины", "nav.logout": "Выйти", "nav.admin": "Панель Archa",

  "a.add": "Добавить", "a.save": "Сохранить", "a.cancel": "Отмена", "a.delete": "Удалить", "a.edit": "Изменить",
  "a.search": "Поиск", "a.loading": "Загрузка…", "a.confirm_delete": "Удалить запись?", "a.close": "Закрыть",
  "a.saved": "Сохранено", "a.copy": "Копировать", "a.copied": "Скопировано", "a.all": "Все", "a.open": "Открыть",

  "auth.login": "Вход", "auth.register": "Регистрация", "auth.email": "Эл. почта", "auth.password": "Пароль (мин. 6 символов)",
  "auth.no_account": "Нет аккаунта? Зарегистрироваться", "auth.have_account": "Уже есть аккаунт? Войти",
  "auth.check_email": "Мы отправили письмо для подтверждения. Откройте его, затем войдите.",

  "shops.create": "Создать магазин", "shops.name": "Название магазина", "shops.slug": "Адрес каталога",
  "shops.slug_hint": "латиница, цифры и дефис, 3–40 символов", "shops.none": "У вас пока нет магазинов.",
  "shops.inactive": "Магазин отключён. Свяжитесь с поддержкой Archa.", "role.owner": "Владелец", "role.staff": "Сотрудник",

  "d.stock_units": "Единиц на складе", "d.stock_cost": "Остаток по себестоимости", "d.stock_value": "Остаток по цене магазина",
  "d.revenue_month": "Продажи за месяц", "d.profit_month": "Прибыль за месяц", "d.profit_total": "Прибыль за всё время",
  "d.low_stock": "Заканчиваются", "d.new_orders": "Новые заказы", "d.recent_sales": "Последние продажи", "d.empty": "Пока нет данных. Начните с товаров или импорта из Excel в настройках.",

  "p.name": "Название", "p.category": "Категория", "p.description": "Описание", "p.site_price": "Цена на сайте",
  "p.delivery": "Доставка", "p.markup": "Наценка", "p.cost": "Себестоимость", "p.price": "Цена для магазина",
  "p.sizes": "Размеры (через запятую)", "p.photos": "Фото", "p.published": "Показывать в каталоге", "p.archived": "В архиве",
  "p.stock": "Остаток", "p.bought": "Куплено", "p.sold": "Продано", "p.new": "Новый товар", "p.show_archived": "Показать архив",
  "p.add_photo": "Добавить фото", "p.hidden": "Скрыт", "p.only_owner": "Товары и цены может менять только владелец",
  "p.uploading": "Загрузка фото…", "p.no_photo": "Нет фото",

  "m.date": "Дата", "m.product": "Товар", "m.qty": "Кол-во", "m.unit_cost": "Себест./ед.", "m.unit_price": "Цена/ед.",
  "m.discount": "Скидка, %", "m.revenue": "Выручка", "m.profit": "Прибыль", "m.total_cost": "Сумма", "m.note": "Комментарий",
  "m.add_purchase": "Добавить поступление", "m.add_sale": "Добавить продажу", "m.add_line": "+ ещё товар",
  "m.choose_product": "Выберите товар", "m.over_stock": "Больше, чем на складе ({n})", "m.month": "Месяц",
  "m.prices_note": "Цены берутся из карточки товара и сохраняются в записи — изменение цен не меняет прошлые месяцы.",
  "m.count": "Записей: {n}", "m.total": "Итого",

  "o.status.new": "Новый", "o.status.confirmed": "Подтверждён", "o.status.completed": "Выполнен", "o.status.cancelled": "Отменён",
  "o.confirm": "Подтвердить", "o.complete": "Продано — записать продажу", "o.cancel": "Отменить заказ",
  "o.customer": "Клиент", "o.phone": "Телефон", "o.total": "Итого", "o.none": "Заказов пока нет",
  "o.channel.form": "Форма", "o.channel.whatsapp": "WhatsApp", "o.channel.telegram": "Telegram", "o.completed_note": "Продажа записана",

  "r.by_month": "По месяцам", "r.by_product": "По товарам", "r.purchase_cost": "Закуплено (себест.)", "r.revenue": "Продажи",
  "r.cogs": "Себестоимость продаж", "r.profit": "Прибыль", "r.stock_end": "Остаток на конец месяца", "r.totals": "Итого",
  "r.export": "Скачать CSV", "r.bought": "Куплено, шт", "r.sold": "Продано, шт",

  "s.shop": "Магазин", "s.description": "Описание для каталога", "s.whatsapp": "WhatsApp (только цифры, например 996555123456)",
  "s.telegram": "Telegram (имя пользователя без @)", "s.currency": "Валюта", "s.catalog_link": "Ссылка на каталог",
  "s.members": "Сотрудники", "s.add_member": "Email сотрудника", "s.member_hint": "Сотрудник должен сначала зарегистрироваться в Archa. Сотрудники записывают поступления, продажи и заказы, но не меняют цены и не удаляют записи.",
  "s.remove": "Убрать", "s.import": "Импорт из Excel",
  "s.import_hint": "Файл с листами «Товары», «Поступления», «Продажи» — как в вашей таблице. Новые товары будут скрыты из каталога, пока вы не добавите фото.",
  "s.import_preview": "Найдено: {p} товаров, {pu} поступлений, {s} продаж", "s.import_run": "Импортировать",
  "s.import_done": "Готово: {p} товаров, {pu} поступлений, {s} продаж", "s.import_warning": "Импорт добавляет записи. Не запускайте его для одного файла дважды.",
  "s.import_skipped": "Пропущено пустых строк: {n}",

  "c.in_stock": "В наличии", "c.out_of_stock": "Нет в наличии", "c.add": "В корзину", "c.cart": "Корзина",
  "c.empty": "Корзина пуста", "c.checkout": "Оформить заказ", "c.name": "Ваше имя", "c.phone": "Телефон",
  "c.comment": "Комментарий (необязательно)", "c.send_form": "Отправить заказ", "c.send_whatsapp": "Заказать в WhatsApp",
  "c.send_telegram": "Заказать в Telegram", "c.sent": "Заказ №{n} отправлен! Магазин свяжется с вами.",
  "c.choose_size": "Выберите размер", "c.size": "Размер", "c.not_found": "Магазин не найден",
  "c.powered": "Сделано на Archa", "c.msg_hello": "Здравствуйте! Заказ №{n}:", "c.msg_total": "Итого",
  "c.tg_copied": "Текст заказа скопирован — вставьте его в чат", "c.search": "Поиск товара", "c.empty_catalog": "Товаров пока нет",

  "ad.active": "Активен", "ad.disabled": "Отключён", "ad.enable": "Включить", "ad.disable": "Отключить", "ad.owner": "Владелец",
  "ad.created": "Создан", "ad.no_access": "Нет доступа",

  "pwa.install": "Установить приложение", "pwa.offline": "Нет интернета — новые записи не сохранятся",
  "pwa.ios1": "Откройте этот сайт в Safari.", "pwa.ios2": "Нажмите кнопку «Поделиться» внизу экрана.",
  "pwa.ios3": "Выберите «На экран „Домой“» и нажмите «Добавить».",
  "err.slug_taken": "Этот адрес уже занят", "err.slug_reserved": "Этот адрес зарезервирован", "err.shop_limit": "Максимум 5 магазинов",
  "err.user_not_found": "Пользователь с таким email не найден — пусть сначала зарегистрируется", "err.forbidden": "Нет доступа",
  "err.order_closed": "Заказ уже закрыт", "err.product_unavailable": "Товар больше недоступен", "err.name_phone_required": "Укажите имя и телефон",
  "err.out_of_stock": "Один из товаров закончился", "err.product_in_use": "У товара есть записи — переместите его в архив",
  "err.product_exists": "Товар с таким названием уже есть", "err.bad_login": "Неверный email или пароль",
  "err.already_registered": "Этот email уже зарегистрирован", "err.email_not_confirmed": "Подтвердите email по ссылке из письма",
  "err.product_deleted": "Один из товаров удалён", "err.shop_not_found": "Магазин не найден",
};

type Key = keyof typeof ru;

const ky: Record<Key, string> = {
  "app.tagline": "Дүкөнүңүз үчүн товар эсеби жана онлайн-каталог",
  "app.sub": "Сатып алуулар, сатуулар, калдыктар жана айлык пайда — Excel'деги формулаларсыз жана катасыз. Кошумча кардарлар WhatsApp же Telegram аркылуу буйрутма бере турган каталог.",
  "app.f1": "Калдык жана пайда өзү эсептелет",
  "app.f2": "Ар бир сатууда баа сакталат — эски айлар өзгөрбөйт",
  "app.f3": "Кардарлар үчүн сүрөттүү каталог жана себет",
  "app.f4": "Кызматкерлерге чектелген мүмкүнчүлүк",
  "app.start": "Акысыз баштоо",

  "nav.dashboard": "Башкы бет", "nav.products": "Товарлар", "nav.purchases": "Сатып алуулар", "nav.sales": "Сатуулар",
  "nav.orders": "Буйрутмалар", "nav.reports": "Отчеттор", "nav.settings": "Жөндөөлөр", "nav.catalog": "Каталог",
  "nav.shops": "Менин дүкөндөрүм", "nav.logout": "Чыгуу", "nav.admin": "Archa панели",

  "a.add": "Кошуу", "a.save": "Сактоо", "a.cancel": "Жокко чыгаруу", "a.delete": "Өчүрүү", "a.edit": "Өзгөртүү",
  "a.search": "Издөө", "a.loading": "Жүктөлүүдө…", "a.confirm_delete": "Жазууну өчүрөсүзбү?", "a.close": "Жабуу",
  "a.saved": "Сакталды", "a.copy": "Көчүрүү", "a.copied": "Көчүрүлдү", "a.all": "Баары", "a.open": "Ачуу",

  "auth.login": "Кирүү", "auth.register": "Катталуу", "auth.email": "Эл. почта", "auth.password": "Сырсөз (эң аз 6 белги)",
  "auth.no_account": "Аккаунтуңуз жокпу? Катталуу", "auth.have_account": "Аккаунтуңуз барбы? Кирүү",
  "auth.check_email": "Ырастоо үчүн кат жөнөттүк. Катты ачып, андан кийин кириңиз.",

  "shops.create": "Дүкөн түзүү", "shops.name": "Дүкөндүн аталышы", "shops.slug": "Каталогдун дареги",
  "shops.slug_hint": "латын тамгалары, сандар жана дефис, 3–40 белги", "shops.none": "Азырынча дүкөнүңүз жок.",
  "shops.inactive": "Дүкөн өчүрүлгөн. Archa колдоо кызматына кайрылыңыз.", "role.owner": "Ээси", "role.staff": "Кызматкер",

  "d.stock_units": "Кампадагы товар, даана", "d.stock_cost": "Калдык (өздүк нарк)", "d.stock_value": "Калдык (дүкөн баасы)",
  "d.revenue_month": "Айлык сатуу", "d.profit_month": "Айлык пайда", "d.profit_total": "Жалпы пайда",
  "d.low_stock": "Түгөнүп баратат", "d.new_orders": "Жаңы буйрутмалар", "d.recent_sales": "Акыркы сатуулар", "d.empty": "Азырынча маалымат жок. Товарлардан же жөндөөлөрдөгү Excel импортунан баштаңыз.",

  "p.name": "Аталышы", "p.category": "Категория", "p.description": "Сүрөттөмө", "p.site_price": "Сайттагы баасы",
  "p.delivery": "Жеткирүү", "p.markup": "Үстөк баа", "p.cost": "Өздүк нарк", "p.price": "Дүкөн баасы",
  "p.sizes": "Өлчөмдөр (үтүр менен)", "p.photos": "Сүрөттөр", "p.published": "Каталогдо көрсөтүү", "p.archived": "Архивде",
  "p.stock": "Калдык", "p.bought": "Сатылып алынды", "p.sold": "Сатылды", "p.new": "Жаңы товар", "p.show_archived": "Архивди көрсөтүү",
  "p.add_photo": "Сүрөт кошуу", "p.hidden": "Жашырылган", "p.only_owner": "Товарларды жана бааларды ээси гана өзгөртө алат",
  "p.uploading": "Сүрөт жүктөлүүдө…", "p.no_photo": "Сүрөт жок",

  "m.date": "Күнү", "m.product": "Товар", "m.qty": "Саны", "m.unit_cost": "Өздүк нарк/даана", "m.unit_price": "Баа/даана",
  "m.discount": "Арзандатуу, %", "m.revenue": "Түшкөн акча", "m.profit": "Пайда", "m.total_cost": "Сумма", "m.note": "Комментарий",
  "m.add_purchase": "Сатып алуу кошуу", "m.add_sale": "Сатуу кошуу", "m.add_line": "+ дагы товар",
  "m.choose_product": "Товарды тандаңыз", "m.over_stock": "Кампадагыдан көп ({n})", "m.month": "Ай",
  "m.prices_note": "Баалар товардын карточкасынан алынып, жазууда сакталат — бааны өзгөртүү мурунку айларды өзгөртпөйт.",
  "m.count": "Жазуулар: {n}", "m.total": "Жалпы",

  "o.status.new": "Жаңы", "o.status.confirmed": "Ырасталды", "o.status.completed": "Аткарылды", "o.status.cancelled": "Жокко чыгарылды",
  "o.confirm": "Ырастоо", "o.complete": "Сатылды — сатууну жазуу", "o.cancel": "Буйрутманы жокко чыгаруу",
  "o.customer": "Кардар", "o.phone": "Телефон", "o.total": "Жалпы", "o.none": "Азырынча буйрутма жок",
  "o.channel.form": "Форма", "o.channel.whatsapp": "WhatsApp", "o.channel.telegram": "Telegram", "o.completed_note": "Сатуу жазылды",

  "r.by_month": "Айлар боюнча", "r.by_product": "Товарлар боюнча", "r.purchase_cost": "Сатылып алынды (өздүк нарк)", "r.revenue": "Сатуулар",
  "r.cogs": "Сатылгандын өздүк наркы", "r.profit": "Пайда", "r.stock_end": "Ай аягындагы калдык", "r.totals": "Жыйынтык",
  "r.export": "CSV жүктөп алуу", "r.bought": "Сатылып алынды, даана", "r.sold": "Сатылды, даана",

  "s.shop": "Дүкөн", "s.description": "Каталог үчүн сүрөттөмө", "s.whatsapp": "WhatsApp (сандар гана, мисалы 996555123456)",
  "s.telegram": "Telegram (@ белгисиз колдонуучу аты)", "s.currency": "Валюта", "s.catalog_link": "Каталогго шилтеме",
  "s.members": "Кызматкерлер", "s.add_member": "Кызматкердин email'и", "s.member_hint": "Кызматкер алгач Archa'га катталышы керек. Кызматкерлер сатып алууларды, сатууларды жана буйрутмаларды жазат, бирок бааларды өзгөртпөйт жана жазууларды өчүрбөйт.",
  "s.remove": "Алып салуу", "s.import": "Excel'ден импорт",
  "s.import_hint": "«Товары», «Поступления», «Продажи» барактары бар файл — сиздин таблицадагыдай. Жаңы товарлар сүрөт кошмоюнча каталогдон жашырылат.",
  "s.import_preview": "Табылды: {p} товар, {pu} сатып алуу, {s} сатуу", "s.import_run": "Импорттоо",
  "s.import_done": "Даяр: {p} товар, {pu} сатып алуу, {s} сатуу", "s.import_warning": "Импорт жазууларды кошот. Бир эле файлды эки жолу иштетпеңиз.",
  "s.import_skipped": "Бош саптар өткөрүлдү: {n}",

  "c.in_stock": "Бар", "c.out_of_stock": "Жок", "c.add": "Себетке", "c.cart": "Себет",
  "c.empty": "Себет бош", "c.checkout": "Буйрутма берүү", "c.name": "Атыңыз", "c.phone": "Телефон",
  "c.comment": "Комментарий (милдеттүү эмес)", "c.send_form": "Буйрутманы жөнөтүү", "c.send_whatsapp": "WhatsApp аркылуу буйрутма",
  "c.send_telegram": "Telegram аркылуу буйрутма", "c.sent": "№{n} буйрутма жөнөтүлдү! Дүкөн сиз менен байланышат.",
  "c.choose_size": "Өлчөмдү тандаңыз", "c.size": "Өлчөм", "c.not_found": "Дүкөн табылган жок",
  "c.powered": "Archa'да жасалган", "c.msg_hello": "Саламатсызбы! №{n} буйрутма:", "c.msg_total": "Жалпы",
  "c.tg_copied": "Буйрутманын тексти көчүрүлдү — чатка чаптаңыз", "c.search": "Товар издөө", "c.empty_catalog": "Азырынча товар жок",

  "ad.active": "Активдүү", "ad.disabled": "Өчүрүлгөн", "ad.enable": "Күйгүзүү", "ad.disable": "Өчүрүү", "ad.owner": "Ээси",
  "ad.created": "Түзүлгөн", "ad.no_access": "Уруксат жок",

  "pwa.install": "Тиркемени орнотуу", "pwa.offline": "Интернет жок — жаңы жазуулар сакталбайт",
  "pwa.ios1": "Бул сайтты Safari'де ачыңыз.", "pwa.ios2": "Экрандын ылдыйындагы «Бөлүшүү» баскычын басыңыз.",
  "pwa.ios3": "«Башкы экранга» тандап, «Кошуу» басыңыз.",
  "err.slug_taken": "Бул дарек бош эмес", "err.slug_reserved": "Бул дарек корголгон", "err.shop_limit": "Эң көп 5 дүкөн",
  "err.user_not_found": "Мындай email менен колдонуучу табылган жок — алгач катталсын", "err.forbidden": "Уруксат жок",
  "err.order_closed": "Буйрутма жабылган", "err.product_unavailable": "Товар жеткиликсиз", "err.name_phone_required": "Атыңызды жана телефонуңузду жазыңыз",
  "err.out_of_stock": "Товарлардын бири түгөндү", "err.product_in_use": "Товардын жазуулары бар — аны архивге жылдырыңыз",
  "err.product_exists": "Мындай аталыштагы товар бар", "err.bad_login": "Email же сырсөз туура эмес",
  "err.already_registered": "Бул email катталган", "err.email_not_confirmed": "Каттагы шилтеме аркылуу email'ди ырастаңыз",
  "err.product_deleted": "Товарлардын бири өчүрүлгөн", "err.shop_not_found": "Дүкөн табылган жок",
};

const dicts: Record<Lang, Record<string, string>> = { ru, ky };

type T = (key: string, vars?: Record<string, string | number>) => string;

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: T }>({
  lang: "ru",
  setLang: () => {},
  t: (k) => k,
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("ru");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("archa.lang");
      if (saved === "ru" || saved === "ky") setLangState(saved);
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === "ky" ? "ky" : "ru";
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem("archa.lang", l); } catch {}
  }, []);

  const t = useCallback<T>((key, vars) => {
    let s = dicts[lang][key] ?? dicts.ru[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  }, [lang]);

  return <Ctx value={{ lang, setLang, t }}>{children}</Ctx>;
}

export function useT() {
  return useContext(Ctx);
}

export function LangSwitch({ className = "" }: { className?: string }) {
  const { lang, setLang } = useT();
  return (
    <div className={`inline-flex rounded-lg border border-stone-300 text-xs font-medium overflow-hidden ${className}`}>
      {(["ru", "ky"] as const).map((l) => (
        <button key={l} type="button" onClick={() => setLang(l)}
          className={`px-2.5 py-1 ${lang === l ? "bg-emerald-800 text-white" : "bg-white text-stone-600 hover:bg-stone-100"}`}>
          {l === "ru" ? "РУ" : "КЫ"}
        </button>
      ))}
    </div>
  );
}
