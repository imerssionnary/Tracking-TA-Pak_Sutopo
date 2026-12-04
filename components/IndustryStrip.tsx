import { INDUSTRY_ENTITIES, INDUSTRY_STRIP, SECTOR_LABEL } from '@/config/industry';

/**
 * Strip kaca kecil berisi pill nama perusahaan inspirasi (maritim, fluida, energi).
 * HP: satu baris yang bisa digeser horizontal (tidak memanjang halaman). Layar lebar: pill membungkus rapi.
 * Hanya teks + ikon generik, tanpa logo resmi.
 */
export default function IndustryStrip({ className = '' }: { className?: string }) {
  return (
    <section
      aria-label={INDUSTRY_STRIP.label}
      className={`glass mx-auto w-full max-w-3xl rounded-2xl px-3 py-2.5 ${className}`}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
        <h2 className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.25em] text-ink/80 sm:w-24 sm:text-left">
          {INDUSTRY_STRIP.label}
        </h2>

        {/* sisi kiri/kanan memudar di HP agar jelas bisa digeser */}
        <ul
          className="-mx-1 flex min-w-0 flex-1 snap-x gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:justify-start sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden"
          style={{
            WebkitMaskImage: 'linear-gradient(to right, transparent, #000 14px, #000 calc(100% - 14px), transparent)',
            maskImage: 'linear-gradient(to right, transparent, #000 14px, #000 calc(100% - 14px), transparent)',
          }}
        >
          {INDUSTRY_ENTITIES.map(({ id, name, sector, icon: Icon }) => (
            <li
              key={id}
              title={`${name} — ${SECTOR_LABEL[sector]}`}
              className="flex shrink-0 snap-start items-center gap-1.5 rounded-full border bg-black/20 py-1 pl-1.5 pr-3 text-xs font-medium text-ink"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent-soft text-accent">
                <Icon size={12} strokeWidth={2.2} aria-hidden />
              </span>
              <span className="whitespace-nowrap">{name}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-1.5 text-[10px] leading-snug text-ink/60 sm:pl-[6.75rem]">{INDUSTRY_STRIP.disclaimer}</p>
    </section>
  );
}
