"use client";

import { Star } from "lucide-react";
import { EmptyState } from "@/components/ui/States";
import type { Review } from "@/types/items";

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function ReviewsList({
  reviews,
  onDelete,
}: {
  reviews: Review[];
  onDelete?: (review: Review) => void;
}) {
  if (reviews.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-line">
        <EmptyState
          icon={Star}
          title="No ratings found"
          description="There are no customer ratings to display yet."
          minHeight={300}
        />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-line overflow-hidden">
      <div className="divide-y divide-divider">
        {reviews.map((review) => (
          <div key={review.id} className="px-5 py-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-[12px] font-bold text-primary">
                  {review.customer_name.charAt(0)}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13px] font-semibold text-text-primary">
                      {review.customer_name}
                    </p>
                    {review.is_verified && (
                      <span className="text-[10px] font-semibold text-success bg-success-light px-1.5 py-0.5 rounded-full">
                        Genuine · Verified
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                        review.review_type === "delivery"
                          ? "bg-blue-50 text-blue-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {review.review_type === "delivery" ? "Delivery" : "Product"}
                    </span>
                    {review.order_code && (
                      <span className="text-[10px] font-medium text-text-muted">
                        #{review.order_code}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-text-muted">{formatDate(review.created_at)}</p>
                </div>
              </div>
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star
                    key={i}
                    className={`w-3.5 h-3.5 ${
                      i <= review.rating
                        ? "text-warning fill-warning"
                        : "text-line2"
                    }`}
                  />
                ))}
              </div>
            </div>
            {review.item_name && (
              <p className="text-[11px] text-primary font-medium mb-1">
                Re: {review.item_name}
              </p>
            )}
            <p className="text-[12px] text-text-secondary leading-relaxed">
              {review.comment}
            </p>
            {onDelete && (
              <button
                onClick={() => onDelete(review)}
                className="text-[11px] text-text-muted hover:text-danger mt-2 transition-colors"
              >
                Delete
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
