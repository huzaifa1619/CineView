export default function ScreeningFormatBadge({ format }) {
  if (!format) return null;
  return <span data-screening-format={format}
    className="inline-block max-w-full break-words rounded-md border border-red-400/25 bg-red-950/55 px-1.5 py-0.5 text-[11px] font-semibold leading-tight text-red-100">
    {format}
  </span>;
}
