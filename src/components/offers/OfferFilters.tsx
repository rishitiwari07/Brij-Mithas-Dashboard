"use client";

const filters = [
  "All",
  "Percentage",
  "Flat",
  "BOGO",
  "Bulk",
  "First Order",
];

export default function OfferFilters({
  active,
  onChange,
}: {
  active: string;
  onChange: (val: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2 mb-5">
      {filters.map((f) => (
        <button
          key={f}
          onClick={() => onChange(f)}
          className={`px-4 py-2 text-[12px] font-semibold rounded-full border transition-all cursor-pointer ${
            active === f
              ? "bg-primary text-white border-primary"
              : "bg-white text-text-secondary border-line hover:border-primary/40 hover:text-primary"
          }`}
        >
          {f}
        </button>
      ))}
    </div>
  );
}
