import DashboardLayout from "@/components/dashboard/DashboardLayout";
import OfferCards from "@/components/apps/OfferCards";

/**
 * `/apps/user/offer-cards` — rename the app's existing chips. Only names
 * change in the app; colors, icons, size and position are untouched.
 */
export default function OfferCardsPage() {
  return (
    <DashboardLayout fullWidth>
      <OfferCards />
    </DashboardLayout>
  );
}
