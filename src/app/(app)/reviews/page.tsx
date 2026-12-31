"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { PageHeader } from "@/components/ui/PageHeader";
import RefreshButton from "@/components/ui/RefreshButton";
import SearchBar from "@/components/items/SearchBar";
import OverallRating from "@/components/reviews/OverallRating";
import RatingDistribution from "@/components/reviews/RatingDistribution";
import ReviewsList from "@/components/reviews/ReviewsList";
import FilterDropdown from "@/components/reviews/FilterDropdown";
import { createClient } from "@/lib/supabase/client";
import { usePageAccess } from "@/components/PermissionsProvider";
import { SkeletonList } from "@/components/ui/loading";
import { deleteReview } from "./actions";
import type { Review } from "@/types/items";

const PAGE_SIZE = 10;

type ReviewTypeFilter = "all" | "product" | "delivery" | "genuine";

export default function ReviewsPage() {
  const [filter, setFilter] = useState("All Ratings");
  const [typeFilter, setTypeFilter] = useState<ReviewTypeFilter>("all");
  const [reviews, setReviews] = useState<Review[]>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchInput, setSearchInput] = useState("");

  const loadReviews = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("reviews")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    if (data) {
      setReviews(data as Review[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    async function load() { await loadReviews(); }
    load();
  }, [loadReviews]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadReviews();
    } finally {
      setRefreshing(false);
    }
  }, [loadReviews]);

  const filteredReviews = useMemo(() => {
    let rows = reviews;
    if (typeFilter === "product") {
      rows = rows.filter((r) => (r.review_type ?? "product") === "product");
    } else if (typeFilter === "delivery") {
      rows = rows.filter((r) => r.review_type === "delivery");
    } else if (typeFilter === "genuine") {
      rows = rows.filter((r) => r.is_verified);
    }
    if (filter !== "All Ratings") {
      const starNum = parseInt(filter.charAt(0));
      rows = rows.filter((r) => r.rating === starNum);
    }
    const q = searchInput.trim().toLowerCase();
    if (q) {
      rows = rows.filter(
        (r) =>
          r.customer_name.toLowerCase().includes(q) ||
          (r.comment || "").toLowerCase().includes(q) ||
          (r.item_name || "").toLowerCase().includes(q) ||
          (r.order_code || "").toLowerCase().includes(q)
      );
    }
    return rows;
  }, [reviews, typeFilter, filter, searchInput]);

  const visibleReviews = filteredReviews.slice(0, visibleCount);

  const totalReviews = reviews.length;

  const overallRating = useMemo(() => {
    if (totalReviews === 0) return 0;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    return sum / totalReviews;
  }, [reviews, totalReviews]);

  const deliveryStats = useMemo(() => {
    const rows = reviews.filter((r) => r.review_type === "delivery");
    const avg = rows.length
      ? rows.reduce((acc, r) => acc + r.rating, 0) / rows.length
      : 0;
    return { count: rows.length, avg };
  }, [reviews]);

  const productStats = useMemo(() => {
    const rows = reviews.filter((r) => (r.review_type ?? "product") === "product");
    const avg = rows.length
      ? rows.reduce((acc, r) => acc + r.rating, 0) / rows.length
      : 0;
    return { count: rows.length, avg };
  }, [reviews]);

  const genuineCount = useMemo(
    () => reviews.filter((r) => r.is_verified).length,
    [reviews]
  );

  const distribution = useMemo(() => {
    return [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: reviews.filter((r) => r.rating === stars).length,
    }));
  }, [reviews]);

  // `view` members can read the ratings but not remove one.
  const { canEdit } = usePageAccess();

  async function handleDelete(review: Review) {
    if (!canEdit) return;
    if (!confirm("Delete this review?")) return;
    try {
      await deleteReview(review.id);
      setReviews((prev) => prev.filter((r) => r.id !== review.id));
    } catch (error) {
      console.error("Failed to delete review:", error);
    }
  }

  return (
    <DashboardLayout fullWidth>
      <PageHeader
        title="Ratings & Reviews"
        description="Listen to your customers and improve your shop."
        actions={
          <>
            <RefreshButton onClick={handleRefresh} refreshing={refreshing} />
            <FilterDropdown value={filter} onChange={setFilter} />
          </>
        }
      />

      <SearchBar value={searchInput} onChange={setSearchInput} />

      <div className="flex flex-wrap items-center gap-2 mb-5">
        {(
          [
            { id: "all", label: `All (${reviews.length})` },
            { id: "product", label: `Product (${productStats.count})` },
            { id: "delivery", label: `Delivery (${deliveryStats.count})` },
            { id: "genuine", label: `Genuine (${genuineCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setTypeFilter(tab.id);
              setVisibleCount(PAGE_SIZE);
            }}
            className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
              typeFilter === tab.id
                ? "bg-primary text-white border-primary"
                : "bg-white text-text-secondary border-line hover:bg-surface-hover"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-line shadow-sm p-6">
          <SkeletonList rows={5} avatar />
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row gap-5">
          <div className="w-full lg:w-[470px] shrink-0 flex flex-col gap-5">
            <OverallRating rating={overallRating} totalReviews={totalReviews} />
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white rounded-2xl border border-line p-4">
                <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
                  Product Avg
                </p>
                <p className="text-[22px] font-bold text-text-primary mt-1">
                  {productStats.count ? `${productStats.avg.toFixed(1)} ★` : "—"}
                </p>
                <p className="text-[11px] text-text-muted mt-0.5">
                  {productStats.count} {productStats.count === 1 ? "review" : "reviews"}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-line p-4">
                <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
                  Delivery Avg
                </p>
                <p className="text-[22px] font-bold text-text-primary mt-1">
                  {deliveryStats.count ? `${deliveryStats.avg.toFixed(1)} ★` : "—"}
                </p>
                <p className="text-[11px] text-text-muted mt-0.5">
                  {deliveryStats.count} {deliveryStats.count === 1 ? "review" : "reviews"}
                </p>
              </div>
            </div>
            <RatingDistribution distribution={distribution} totalReviews={totalReviews} />
          </div>

          <div className="flex-1 flex flex-col gap-5">
            <ReviewsList
              reviews={visibleReviews}
              onDelete={canEdit ? handleDelete : undefined}
            />

            {visibleCount < filteredReviews.length && (
              <button
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="w-full py-3.5 text-[13px] font-semibold text-primary bg-white border border-line rounded-2xl hover:bg-primary/5 hover:border-primary/40 transition-all"
              >
                Load More Reviews ({filteredReviews.length - visibleCount} remaining)
              </button>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
