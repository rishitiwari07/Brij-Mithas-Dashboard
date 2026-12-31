import Dashboard from "@/components/Dashboard";
import { getDashboardCardOrder, getDashboardOverview } from "./actions";

/**
 * `/dashboard` — the overview screen the sidebar and the header breadcrumb link
 * to. It needs no checks of its own: `app/(app)/layout.tsx` already requires a
 * session *and* an active `restaurant_admin_users` row for every page in the
 * group.
 *
 * The saved card order is read here rather than in the browser so the server
 * render already carries this restaurant's layout — no default order, then a
 * shuffle. A saved order that is missing, stale or unreadable falls back to the
 * default one instead of blocking the page. The overview data (revenue,
 * orders, trends, recent transactions) is fetched on the same server render so
 * the cards are never blank while the page loads.
 */
export default async function DashboardPage() {
  const [cardOrder, overview] = await Promise.all([
    getDashboardCardOrder(),
    getDashboardOverview(),
  ]);

  return <Dashboard initialOrder={cardOrder} initialData={overview} />;
}
