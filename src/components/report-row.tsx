import { ChevronDown } from "lucide-react";

export function ReportRow({
  title,
  profit,
  metrics,
  negative,
}: {
  title: string;
  profit: string;
  metrics: [string, string][];
  negative: boolean;
}) {
  return (
    <details className="group px-3 text-sm tabular-nums wrap-anywhere">
      <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center justify-between gap-2 py-3">
        <span className="font-medium">{title}</span>
        <span className="ml-auto flex items-center gap-2">
          <strong className={negative ? "text-red-700" : "text-emerald-800"}>
            {profit}
          </strong>
          <ChevronDown size={16} className="shrink-0 group-open:rotate-180" />
        </span>
      </summary>
      <dl className="space-y-2 pb-4">
        {metrics.map(([name, value]) => (
          <div key={name} className="flex flex-wrap justify-between gap-x-3">
            <dt className="text-stone-500">{name}</dt>
            <dd className="ml-auto font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
