import { formatDateShort } from "@/shared/utils";

interface DateCellProps {
  value?: string;
  colorScheme?: "emerald" | "cyan";
}

export default function DateCell({
  value,
  colorScheme,
}: DateCellProps) {
  if (!value) {
    return (
      <span className="text-slate-400 dark:text-zinc-600 tabular-nums text-xs whitespace-nowrap">
        —
      </span>
    );
  }

  const textClass =
    colorScheme === "emerald"
      ? "text-emerald-600 dark:text-emerald-400 font-semibold"
      : colorScheme === "cyan"
        ? "text-cyan-600 dark:text-cyan-400 font-semibold"
        : "text-slate-600 dark:text-zinc-400";

  return (
    <span
      className={`tabular-nums text-xs whitespace-nowrap inline-block ${textClass}`}
    >
      {formatDateShort(value)}
    </span>
  );
}
