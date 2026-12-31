"use client";

import { Star } from "lucide-react";

interface Distribution {
  stars: number;
  count: number;
}

export default function RatingDistribution({
  distribution,
  totalReviews,
}: {
  distribution: Distribution[];
  totalReviews: number;
}) {
  return (
    <div className="bg-white rounded-2xl border border-line p-5">
      <h3 className="text-[14px] font-bold text-text-primary mb-4">
        Rating Distribution
      </h3>

      <div className="space-y-2.5">
        {distribution.map((d) => {
          const pct = totalReviews > 0 ? (d.count / totalReviews) * 100 : 0;
          return (
            <div key={d.stars} className="flex items-center gap-3">
              {/* Star label */}
              <div className="flex items-center gap-1 w-[42px] shrink-0">
                <span className="text-[12px] font-medium text-text-secondary">
                  {d.stars}
                </span>
                <Star className="w-3 h-3 text-warning fill-warning" />
              </div>

              {/* Bar */}
              <div className="flex-1 h-[8px] bg-divider rounded-full overflow-hidden">
                <div
                  className="h-full bg-warning rounded-full transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>

              {/* Count */}
              <span className="text-[12px] text-text-muted w-[24px] text-right shrink-0">
                {d.count}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
