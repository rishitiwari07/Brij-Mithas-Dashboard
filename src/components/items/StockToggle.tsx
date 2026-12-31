"use client";

/**
 * `onToggle` is omitted for a member with `view` only: the switch then shows the
 * state without offering the change (the action refuses it server-side too).
 */
export default function StockToggle({
  available,
  onToggle,
}: {
  available: boolean;
  onToggle?: () => void;
}) {
  const pill = (
    <span
      className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow-md transition-all duration-300 ease-out ${
        available ? "translate-x-[21px]" : "translate-x-[2px]"
      }`}
    />
  );

  if (!onToggle) {
    return (
      <span
        role="img"
        aria-label={available ? "In stock" : "Out of stock"}
        className={`relative inline-flex h-[22px] w-[42px] items-center rounded-full opacity-70 ${
          available ? "bg-success" : "bg-line2"
        }`}
      >
        {pill}
      </span>
    );
  }

  return (
    <button
      onClick={onToggle}
      className={`relative inline-flex h-[22px] w-[42px] items-center rounded-full transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-offset-2 ${
        available
          ? "bg-success focus:ring-success/30"
          : "bg-line2 focus:ring-gray-300"
      }`}
    >
      {pill}
    </button>
  );
}
