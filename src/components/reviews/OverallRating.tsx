"use client";

import { Star } from "lucide-react";

export default function OverallRating({
  rating,
  totalReviews,
}: {
  rating: number;
  totalReviews: number;
}) {
  return (
    <div className="bg-white rounded-2xl border border-line p-6 flex flex-col items-center text-center">
      <div className="w-14 h-14 rounded-full border border-line flex items-center justify-center mb-4">
        <Star className="w-7 h-7 text-warning fill-warning" />
      </div>

      <span className="text-[36px] font-bold text-text-primary leading-none">
        {rating.toFixed(1)}
      </span>

      <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mt-2">
        Overall Rating
      </span>

      {/* Filled stars based on rating */}
      <div className="flex items-center gap-1 mt-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            className={`w-4 h-4 ${
              i <= Math.round(rating)
                ? "text-warning fill-warning"
                : "text-line2"
            }`}
          />
        ))}
      </div>

      <p className="text-[12px] text-text-muted mt-3">
        Based on {totalReviews} {totalReviews === 1 ? "review" : "reviews"}
      </p>
    </div>
  );
}
