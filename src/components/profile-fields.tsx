"use client";

import { useState } from "react";
import { BadgeCheck, ImagePlus, X } from "lucide-react";
import { PHOTO_BUCKET, photoUrl, supabase } from "@/lib/supabase";
import { shrink } from "@/lib/image";
import { DEFAULT_TZ } from "@/lib/tz";
import { Field, Select } from "./ui";

const DAYS_RU = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const DAYS_KY = ["Дш", "Шш", "Шр", "Бш", "Жм", "Иш", "Жк"];
const ZONES = ["Asia/Bishkek", "Asia/Almaty", "Asia/Tashkent", "Asia/Dushanbe", "Europe/Moscow"];

/** Weekly hours, Monday first; '' = day off. A close time before the open time runs past midnight. */
export function ScheduleEditor({
  value,
  timezone,
  onChange,
  onZone,
  ky,
  disabled,
}: {
  value: string[] | undefined;
  timezone: string | undefined;
  onChange: (next: string[]) => void;
  onZone: (tz: string) => void;
  ky: boolean;
  disabled?: boolean;
}) {
  const days = value?.length === 7 ? value : [];
  const set = (i: number, range: string) => {
    const next = days.length === 7 ? days.slice() : Array(7).fill("");
    next[i] = range;
    onChange(next);
  };
  const labels = ky ? DAYS_KY : DAYS_RU;
  const zone = timezone || DEFAULT_TZ;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-stone-600">{ky ? "Иштөө графиги" : "График работы"}</span>
        <div className="flex items-center gap-2">
          {days.length === 7 && (
            <button type="button" className="text-xs text-stone-500 underline" disabled={disabled} onClick={() => onChange([])}>
              {ky ? "Тазалоо" : "Очистить"}
            </button>
          )}
          <Select
            aria-label={ky ? "Убакыт алкагы" : "Часовой пояс"}
            className="!w-auto !py-1 text-xs"
            value={zone}
            disabled={disabled}
            onChange={(e) => onZone(e.target.value)}
          >
            {[...new Set([zone, ...ZONES])].map((z) => (
              <option key={z} value={z}>{z.replace("_", " ")}</option>
            ))}
          </Select>
        </div>
      </div>
      {labels.map((label, i) => {
        const range = days[i] ?? "";
        const [open, close] = range ? range.split("-") : ["10:00", "20:00"];
        return (
          <div key={label} className="flex min-h-10 items-center gap-2 text-sm">
            <label className="flex w-14 items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-emerald-800"
                checked={!!range}
                disabled={disabled}
                onChange={(e) => set(i, e.target.checked ? "10:00-20:00" : "")}
              />
              {label}
            </label>
            {range ? (
              <>
                <input
                  type="time"
                  aria-label={label + " " + (ky ? "ачылат" : "открытие")}
                  className="rounded-lg border border-stone-300 px-2 py-1"
                  value={open}
                  disabled={disabled}
                  onChange={(e) => e.target.value && set(i, `${e.target.value}-${close}`)}
                />
                –
                <input
                  type="time"
                  aria-label={label + " " + (ky ? "жабылат" : "закрытие")}
                  className="rounded-lg border border-stone-300 px-2 py-1"
                  value={close}
                  disabled={disabled}
                  onChange={(e) => e.target.value && set(i, `${open}-${e.target.value}`)}
                />
              </>
            ) : (
              <span className="text-stone-400">{ky ? "Дем алыш" : "Выходной"}</span>
            )}
          </div>
        );
      })}
      <p className="text-xs text-stone-400">
        {ky
          ? "Каталогдо «Азыр ачык / жабык» белгиси көрсөтүлөт"
          : "В каталоге появится отметка «Открыто / Закрыто сейчас»"}
      </p>
    </div>
  );
}

/** Store photos shown on the catalog's shop card (max 12) */
export function GalleryEditor({
  shopId,
  value,
  onChange,
  ky,
  disabled,
}: {
  shopId: string;
  value: string[] | undefined;
  onChange: (next: string[]) => void;
  ky: boolean;
  disabled?: boolean;
}) {
  const photos = value ?? [];
  const [uploading, setUploading] = useState(false);
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    const added: string[] = [];
    for (const f of Array.from(files).slice(0, 12 - photos.length)) {
      const path = `${shopId}/gallery/${crypto.randomUUID()}.webp`;
      const { error } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(path, await shrink(f, 1600), { contentType: "image/webp" });
      if (!error) added.push(path);
    }
    setUploading(false);
    if (added.length) onChange([...photos, ...added]);
  }
  return (
    <Field label={(ky ? "Дүкөндүн сүрөттөрү" : "Фото магазина") + ` · ${photos.length}/12`}>
      <div className="flex flex-wrap gap-2">
        {photos.map((ph) => (
          <div key={ph} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl(ph)} alt="" className="h-20 w-20 rounded-lg object-cover" />
            {!disabled && (
              <button
                type="button"
                aria-label={ky ? "Өчүрүү" : "Удалить"}
                className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white"
                onClick={() => onChange(photos.filter((p) => p !== ph))}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
        {!disabled && photos.length < 12 && (
          <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-stone-300 text-xs text-stone-500 hover:border-emerald-700">
            <ImagePlus className="h-5 w-5" />
            {uploading ? "…" : ky ? "Кошуу" : "Добавить"}
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              disabled={uploading}
              onChange={(e) => { void upload(e.target.files); e.target.value = ""; }}
            />
          </label>
        )}
      </div>
    </Field>
  );
}

export function VerifiedNote({ verified, ky }: { verified?: boolean; ky: boolean }) {
  return verified ? (
    <p className="flex items-center gap-1.5 text-sm text-emerald-800">
      <BadgeCheck size={16} />
      {ky ? "Дүкөн текшерилген — каталогдо белги көрсөтүлөт" : "Магазин проверен — в каталоге показан значок"}
    </p>
  ) : (
    <p className="text-xs text-stone-500">
      {ky
        ? "«Текшерилген» белгисин Archa командасы берет"
        : "Значок «Проверен» выдаёт команда Archa после проверки магазина"}
    </p>
  );
}
