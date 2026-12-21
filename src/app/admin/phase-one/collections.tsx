import { useState } from "react";
import { ArrowDown, ArrowUp, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Card, ErrorText, Field, Input, Modal } from "@/components/ui";
import type { Collection, Props } from "./model";

function move<T>(items: T[], index: number, delta: number) {
  const copy = items.slice();
  copy.splice(index + delta, 0, ...copy.splice(index, 1));
  return copy;
}

export default function Collections({ data, save, busy, ky }: Props) {
  const { collections, products, promos } = data;
  const [draft, setDraft] = useState<Collection | null>(null);
  const [error, setError] = useState("");
  const edit = (collection: Collection | null) => {
    setDraft(collection);
    setError("");
  };
  const locked =
    draft &&
    promos.some(
      (p) => p.scope === "collection" && p.targets.includes(draft.id),
    );
  async function persist(next: Collection[]) {
    if (await save({ collections: next })) edit(null);
    else setError(ky ? "Сакталган жок" : "Не удалось сохранить");
  }
  function submit() {
    if (!draft) return;
    const name = draft.name.trim();
    if (
      !name ||
      collections.some(
        (c) => c.id !== draft.id && c.name.toLowerCase() === name.toLowerCase(),
      )
    )
      return setError(ky ? "Башка ат тандаңыз" : "Укажите уникальное название");
    const collection = { ...draft, id: draft.id || crypto.randomUUID(), name };
    return persist(
      draft.id
        ? collections.map((c) => (c.id === draft.id ? collection : c))
        : [...collections, collection],
    );
  }
  function arrows(
    index: number,
    length: number,
    onMove: (delta: number) => void,
    name: string,
  ) {
    return (
      <div className="flex">
        <Button
          variant="ghost"
          className="px-2"
          disabled={busy || !index}
          aria-label={(ky ? "Өйдө " : "Выше ") + name}
          onClick={() => onMove(-1)}
        >
          <ArrowUp size={16} />
        </Button>
        <Button
          variant="ghost"
          className="px-2"
          disabled={busy || index === length - 1}
          aria-label={(ky ? "Ылдый " : "Ниже ") + name}
          onClick={() => onMove(1)}
        >
          <ArrowDown size={16} />
        </Button>
      </div>
    );
  }
  const add = ky ? "Жаңы топтом" : "Новая подборка";
  const remove = ky ? "Өчүрүү" : "Удалить";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-500">
          {ky
            ? "Жебелер менен витринадагы иретти өзгөртүңүз"
            : "Стрелками меняйте порядок на витрине"}
        </p>
        <Button
          disabled={busy}
          onClick={() => edit({ id: "", name: "", products: [] })}
        >
          <Plus size={16} />
          {add}
        </Button>
      </div>
      {!draft && <ErrorText>{error}</ErrorText>}
      {!collections.length && (
        <Card className="p-8 text-center text-sm text-stone-500">
          <Layers className="mx-auto mb-3 text-emerald-800" />
          {ky
            ? "Товарларды темалар боюнча топтоңуз"
            : "Объедините товары по теме или сезону"}
        </Card>
      )}
      {collections.map((c, i) => (
        <Card
          key={c.id}
          className="flex items-center gap-2 p-3 sm:gap-4 sm:p-5"
        >
          <span className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 font-semibold text-emerald-800 sm:flex">
            {i + 1}
          </span>
          <button
            type="button"
            className="min-w-0 flex-1 text-left"
            disabled={busy}
            onClick={() => edit(c)}
          >
            <div className="truncate font-semibold">{c.name}</div>
            <div className="mt-1 truncate text-sm text-stone-500">
              {c.products.length} ·{" "}
              {c.products
                .map((id) => products.find((p) => p.id === id)?.name)
                .join(", ")}
            </div>
          </button>
          {arrows(
            i,
            collections.length,
            (d) => persist(move(collections, i, d)),
            c.name,
          )}
          <Button
            variant="secondary"
            disabled={busy}
            aria-label={(ky ? "Өзгөртүү " : "Изменить ") + c.name}
            onClick={() => edit(c)}
          >
            <Pencil size={16} />
          </Button>
        </Card>
      ))}
      {draft && (
        <Modal
          open
          title={
            draft.id ? (ky ? "Топтомду өзгөртүү" : "Изменить подборку") : add
          }
          onClose={() => !busy && edit(null)}
        >
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <Field label={ky ? "Аты" : "Название"}>
              <Input
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </Field>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">
                {ky ? "Товарлар" : "Товары"} · {draft.products.length}
              </legend>
              {!products.length && (
                <p className="text-sm text-stone-500">
                  {ky ? "Адегенде товар кошуңуз" : "Сначала добавьте товар"}
                </p>
              )}
              <div className="max-h-[42vh] space-y-1 overflow-y-auto">
                {[
                  ...draft.products,
                  ...products
                    .map((p) => p.id)
                    .filter((id) => !draft.products.includes(id)),
                ].map((id, i) => {
                  const name = products.find((p) => p.id === id)?.name ?? id;
                  const active = i < draft.products.length;
                  return (
                    <div
                      key={id}
                      className={`flex items-center rounded-xl px-2 ${active ? "bg-emerald-50" : "bg-stone-50"}`}
                    >
                      <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="size-4 shrink-0 accent-emerald-800"
                          checked={active}
                          onChange={() =>
                            setDraft({
                              ...draft,
                              products: active
                                ? draft.products.filter((p) => p !== id)
                                : [...draft.products, id],
                            })
                          }
                        />
                        <span className="truncate">{name}</span>
                      </label>
                      {active &&
                        arrows(
                          i,
                          draft.products.length,
                          (d) =>
                            setDraft({
                              ...draft,
                              products: move(draft.products, i, d),
                            }),
                          name,
                        )}
                    </div>
                  );
                })}
              </div>
            </fieldset>
            {locked && (
              <p className="text-xs text-stone-500">
                {ky
                  ? "Акцияда колдонулган топтомду өчүрүүгө болбойт"
                  : "Подборка участвует в акции. Удаление недоступно."}
              </p>
            )}
            <ErrorText>{error}</ErrorText>
            <div className="flex flex-wrap justify-end gap-2">
              {draft.id && (
                <Button
                  variant="danger"
                  className="mr-auto"
                  aria-label={remove}
                  disabled={busy || !!locked}
                  onClick={() => {
                    if (!locked && confirm(remove + " «" + draft.name + "»?"))
                      void persist(
                        collections.filter((c) => c.id !== draft.id),
                      );
                  }}
                >
                  <Trash2 size={16} />
                </Button>
              )}
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => edit(null)}
              >
                {ky ? "Жабуу" : "Отмена"}
              </Button>
              <Button type="submit" disabled={busy || !draft.products.length}>
                {ky ? "Сактоо" : "Сохранить"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
