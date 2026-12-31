import DashboardLayout from "@/components/dashboard/DashboardLayout";
import UserAppCards from "@/components/apps/UserAppCards";
import { getUserAppCardOrder } from "./card-order-actions";

/**
 * `/apps/user` — the User App configuration hub.
 *
 * The saved card order is read here (server-side, inside the `(app)` guard) so
 * the first render already has this restaurant's layout. A missing, stale or
 * unreadable order falls back to the default one instead of blocking the page.
 */
export default async function UserAppPage() {
  const cardOrder = await getUserAppCardOrder();

  return (
    <DashboardLayout fullWidth>
      <UserAppCards initialOrder={cardOrder} />
    </DashboardLayout>
  );
}
