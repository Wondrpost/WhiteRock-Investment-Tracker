import { cardClass } from "@/components/ui";

const pulse = "animate-pulse rounded-lg bg-neutral-100 dark:bg-neutral-800";

/** Placeholder layout shown during the very first /api/portfolio fetch. */
export default function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat portofolio" className="space-y-6">
      <div className="space-y-3">
        <div className={`${pulse} h-6 w-48`} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className={`${cardClass} space-y-5 p-4`}>
              <div className="flex justify-between">
                <div className={`${pulse} h-6 w-28 rounded-full`} />
                <div className={`${pulse} h-8 w-12`} />
              </div>
              <div className="flex items-end justify-between">
                <div className={`${pulse} h-10 w-32`} />
                <div className={`${pulse} h-11 w-24`} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className={`${cardClass} space-y-3 p-5 lg:col-span-8`}>
          <div className={`${pulse} h-6 w-44`} />
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={`${pulse} h-11 w-full`} />
          ))}
        </div>
        <div className="space-y-6 lg:col-span-4">
          <div className={`${cardClass} space-y-4 p-5`}>
            <div className={`${pulse} h-6 w-52`} />
            <div className="mx-auto size-[200px] animate-pulse rounded-full border-[28px] border-neutral-100 dark:border-neutral-800" />
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className={`${pulse} h-5 w-full`} />
            ))}
          </div>
          <div className={`${cardClass} h-[100px] animate-pulse`} />
        </div>
      </div>
    </div>
  );
}
