import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  BadgeCheck,
  Clock3,
  MapPin,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import { Badge, Button, Card, Field, Input, Textarea } from "@/components/ui";
import type { Profile, Props } from "./model";

const days = (ky: boolean) =>
  ky
    ? ["Дш", "Шш", "Шр", "Бш", "Жм", "Иш", "Жк"]
    : ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

function secure(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

const imageUrl = (url: string) =>
  secure(url) || /^\/demo\/[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(url);

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bishkek",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function opening(hours: string[]) {
  const parts = clock.formatToParts(new Date());
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  const today = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(
    part("weekday")!,
  );
  const time = part("hour") + ":" + part("minute");
  const [start, end] = hours[today]?.split("-") ?? [];
  const [prev, until] = hours[(today + 6) % 7]?.split("-") ?? [];
  const open =
    (prev > until && time < until) ||
    (time >= start && (end < start || time < end));
  return { today, open };
}

export function BusinessCard({
  profile,
  ky,
}: {
  profile: Profile;
  ky: boolean;
}) {
  const {
    name,
    description,
    gallery,
    address,
    phone,
    hours,
    socials,
    verified,
  } = profile;
  const [{ today, open }, setStatus] = useState(() => opening(hours));
  useEffect(() => {
    const update = () => setStatus(opening(hours));
    const initial = setTimeout(update, 0);
    const timer = setInterval(update, 10000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [hours]);
  const photos = gallery.filter(imageUrl);
  const dial = phone.replace(/[^\d+]/g, "");
  const external = { target: "_blank", rel: "noopener noreferrer" };
  return (
    <Card className="min-w-0 overflow-hidden text-sm [overflow-wrap:anywhere]">
      {photos.length > 0 && (
        <div className="flex snap-x snap-mandatory gap-1 overflow-x-auto bg-stone-50">
          {photos.map((src, i) => (
            <a
              key={i}
              href={src}
              {...external}
              className="h-48 w-3/4 shrink-0 snap-start only:w-full sm:w-64"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={name + " · " + (i + 1)}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="size-full object-cover"
              />
            </a>
          ))}
        </div>
      )}
      <div className="space-y-4 p-4 sm:p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold text-emerald-900">{name}</h2>
            {verified && (
              <Badge tone="green">
                <BadgeCheck size={15} className="mr-1" />
                {ky ? "Ырасталган" : "Проверен"}
              </Badge>
            )}
          </div>
          <p className="mt-1 whitespace-pre-line text-stone-600">
            {description}
          </p>
        </div>
        <details className="rounded-xl bg-stone-50 p-3">
          <summary className="cursor-pointer">
            <Clock3 size={15} className="mr-1 inline" />
            <strong
              suppressHydrationWarning
              className={open ? "text-emerald-800" : "text-stone-600"}
            >
              {open ? (ky ? "Ачык" : "Открыто") : ky ? "Жабык" : "Закрыто"}
            </strong>{" "}
            <span suppressHydrationWarning>
              {hours[today]?.replace("-", " – ")} · Бишкек
            </span>
          </summary>
          <dl className="mt-2 border-t border-stone-200 pt-2 tabular-nums">
            {days(ky).map((day, i) => (
              <div
                key={day}
                className={`flex justify-between py-1 ${i === today ? "font-semibold text-emerald-800" : ""}`}
              >
                <dt>{day}</dt>
                <dd>
                  {hours[i]?.replace("-", " – ") ||
                    (ky ? "Эс алуу" : "Выходной")}
                </dd>
              </div>
            ))}
          </dl>
        </details>
        {address && (
          <a
            {...external}
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
            className="flex items-center gap-2 text-emerald-800 hover:underline"
          >
            <MapPin size={17} className="shrink-0" />
            {address}
            <ArrowUpRight size={14} className="shrink-0" />
          </a>
        )}
        {dial && (
          <a
            href={"tel:" + dial}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-800 p-2 font-medium text-white hover:bg-emerald-900"
          >
            <Phone size={16} />
            {phone}
          </a>
        )}
        <div className="flex flex-wrap gap-3 empty:hidden">
          {Object.entries(socials).map(
            ([network, url]) =>
              secure(url) && (
                <a
                  key={network}
                  {...external}
                  href={url}
                  className="flex items-center gap-1 font-medium text-emerald-800 hover:underline"
                >
                  {network}
                  <ArrowUpRight size={14} />
                </a>
              ),
          )}
        </div>
      </div>
    </Card>
  );
}

export default function ProfileEditor({ data, save, busy, ky }: Props) {
  const [draft, setDraft] = useState<Partial<Omit<Profile, "verified">>>({});
  const profile = { ...data.profile, ...draft };
  const { socials, gallery, hours, verified } = profile;
  const networks = Object.keys(socials);
  for (const network of ["Instagram", "Telegram", "WhatsApp"]) {
    if (!networks.some((n) => n.toLowerCase() === network.toLowerCase()))
      networks.push(network);
  }
  const change = (patch: typeof draft) =>
    setDraft((old) => ({ ...old, ...patch }));
  function setDay(i: number, value: string) {
    change({ hours: hours.map((h, j) => (j === i ? value : h)) });
  }
  const error = !profile.name.trim()
    ? ky
      ? "Дүкөндүн атын жазыңыз"
      : "Укажите название магазина"
    : Object.values(socials).some((url) => url && !secure(url)) ||
        gallery.some((url) => url && !imageUrl(url))
      ? ky
        ? "HTTPS шилтемесин колдонуңуз"
        : "Используйте ссылки HTTPS"
      : hours.some(
            (h) =>
              h &&
              (!/^\d\d:\d\d-\d\d:\d\d$/.test(h) ||
                h.slice(0, 5) === h.slice(6)),
          )
        ? ky
          ? "Иштөө убактысын текшериңиз"
          : "Проверьте время открытия и закрытия"
        : "";
  const section = "space-y-4 p-4 sm:p-5";
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <form
        className="min-w-0"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || error) return;
          const next = {
            ...profile,
            name: profile.name.trim(),
            gallery: gallery.filter(Boolean),
            socials: Object.fromEntries(
              Object.entries(socials).filter(([, url]) => url),
            ),
          };
          if (await save({ profile: next })) setDraft({});
        }}
      >
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <Card className={section}>
            <h2 className="font-semibold">
              {ky ? "Дүкөн жөнүндө" : "О магазине"}
            </h2>
            <Field label={ky ? "Аталышы" : "Название"}>
              <Input
                required
                value={profile.name}
                onChange={(e) => change({ name: e.target.value })}
              />
            </Field>
            <Field label={ky ? "Сүрөттөмө" : "Описание"}>
              <Textarea
                rows={3}
                value={profile.description}
                onChange={(e) => change({ description: e.target.value })}
              />
            </Field>
            <Field label={ky ? "Дарек" : "Адрес"}>
              <Input
                value={profile.address}
                onChange={(e) => change({ address: e.target.value })}
              />
            </Field>
            <Field label="Телефон">
              <Input
                type="tel"
                placeholder="+996"
                value={profile.phone}
                onChange={(e) => change({ phone: e.target.value })}
              />
            </Field>
            {networks.map((network) => (
              <Field label={network} key={network}>
                <Input
                  type="url"
                  placeholder="https://"
                  value={socials[network] || ""}
                  onChange={(e) =>
                    change({
                      socials: { ...socials, [network]: e.target.value.trim() },
                    })
                  }
                />
              </Field>
            ))}
          </Card>
          <Card className={section}>
            <h2 className="font-semibold">
              {ky ? "Иштөө убактысы" : "График работы"} · Бишкек
            </h2>
            <div className="divide-y divide-stone-100">
              {days(ky).map((day, i) => {
                const [start, end] = hours[i]?.split("-") || [];
                return (
                  <div key={day} className="flex items-center gap-2 py-2">
                    <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                      <input
                        type="checkbox"
                        className="size-4 accent-emerald-800"
                        checked={!!hours[i]}
                        onChange={(e) =>
                          setDay(i, e.target.checked ? "09:00-18:00" : "")
                        }
                      />
                      {day}
                    </label>
                    {hours[i] ? (
                      <div className="ml-auto grid min-w-0 max-w-64 grid-cols-2 gap-1">
                        <Input
                          type="time"
                          required
                          className="min-w-0 px-1!"
                          aria-label={day + (ky ? " ачылат" : " открытие")}
                          value={start}
                          onChange={(e) =>
                            setDay(i, e.target.value + "-" + end)
                          }
                        />
                        <Input
                          type="time"
                          required
                          className="min-w-0 px-1!"
                          aria-label={day + (ky ? " жабылат" : " закрытие")}
                          value={end}
                          onChange={(e) =>
                            setDay(i, start + "-" + e.target.value)
                          }
                        />
                      </div>
                    ) : (
                      <span className="ml-auto text-sm text-stone-500">
                        {ky ? "Эс алуу" : "Выходной"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
          <Card className={section}>
            <h2 className="font-semibold">{ky ? "Сүрөттөр" : "Галерея"}</h2>
            {gallery.map((url, i) => (
              <div key={i} className="flex gap-1">
                <Input
                  aria-label={`Фото ${i + 1}`}
                  placeholder="https://"
                  value={url}
                  onChange={(e) =>
                    change({
                      gallery: gallery.map((photo, j) =>
                        i === j ? e.target.value.trim() : photo,
                      ),
                    })
                  }
                />
                <Button
                  variant="ghost"
                  aria-label={(ky ? "Өчүрүү " : "Удалить фото ") + (i + 1)}
                  onClick={() =>
                    change({ gallery: gallery.filter((_, j) => i !== j) })
                  }
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            ))}
            <Button
              variant="secondary"
              disabled={gallery.length >= 8}
              onClick={() => change({ gallery: [...gallery, ""] })}
            >
              <Plus size={16} />
              {ky ? "Сүрөт кошуу" : "Добавить фото"}
            </Button>
          </Card>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!!error || busy}>
              {ky ? "Сактоо" : "Сохранить профиль"}
            </Button>
            <Button variant="secondary" onClick={() => setDraft({})}>
              {ky ? "Жокко чыгаруу" : "Отменить"}
            </Button>
          </div>
        </fieldset>
      </form>
      <aside className="min-w-0 space-y-4">
        <Card className="flex items-center justify-between gap-3 p-4">
          <div>
            <h2 className="font-semibold">
              {ky ? "Дүкөндү ырастоо" : "Верификация магазина"}
            </h2>
            <p className="text-xs text-stone-500">
              {ky
                ? "Администратор гана өзгөртө алат"
                : "Доступно только администратору"}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={verified}
            disabled={busy}
            aria-label={ky ? "Дүкөндү ырастоо" : "Верификация магазина"}
            className={`w-12 shrink-0 rounded-full p-1 transition-colors disabled:opacity-50 ${verified ? "bg-emerald-800" : "bg-stone-300"}`}
            onClick={() =>
              save({ profile: { ...data.profile, verified: !verified } })
            }
          >
            <span
              className={`block size-5 rounded-full bg-white shadow-sm transition-transform ${verified ? "translate-x-5" : ""}`}
            />
          </button>
        </Card>
        <h2 className="font-semibold">
          {ky ? "Кардарлар ушундай көрөт" : "Как видят покупатели"}
        </h2>
        <BusinessCard profile={profile} ky={ky} />
      </aside>
    </div>
  );
}
