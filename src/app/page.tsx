"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Dashboard from "@/components/Dashboard";
import LoginComponent from "@/components/LoginComponent";
import { AppShell } from "@/components/layout/AppShell";
import { PermissionsProvider } from "@/components/PermissionsProvider";
import { AuthLoading, useSupabase } from "./providers";
import { canEnterDashboard } from "@/lib/access";
import {
  canViewPage,
  firstAccessibleHref,
  type PagePermissions,
} from "@/lib/page-access";
import { NOT_AUTHORISED_MESSAGE } from "@/lib/messages";

/**
 * `/` — the login gate. Once there is a session *and* an active
 * `public.restaurant_admin_users` row for its email/phone, it shows the dashboard.
 *
 * This screen is client-rendered, so it repeats the gate the `(app)` group
 * layout applies on the server: a session alone is not enough, and the member's
 * own page levels decide what they land on. Someone holding a member row but no
 * page at all is signed out, and someone without `Dashboard` is forwarded to the
 * first page they may open — exactly what the server guard does.
 *
 * `/` is the login gate, so it sits outside the `(app)` route group and cannot
 * inherit that group's shell. The authenticated view therefore mounts the same
 * shared `AppShell` (sidebar + header) here, so the post-login screen renders
 * through the shell exactly like every `(app)` route — rather than painting the
 * dashboard full-width with no chrome. The unauthenticated states (login card,
 * loading) intentionally stay shell-less.
 */
export default function Home() {
  const { supabase, session, loading } = useSupabase();
  const router = useRouter();
  const [notAuthorised, setNotAuthorised] = useState(false);
  const [permissions, setPermissions] = useState<PagePermissions | null>(null);
  // Transient RPC failure (network / DB hiccup): NOT a membership verdict.
  // The session is kept and the user may retry — only a definitive "not a
  // member" answer from the database is allowed to sign anyone out.
  const [gateError, setGateError] = useState(false);
  const [gateAttempt, setGateAttempt] = useState(0);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;

    (async () => {
      const [levelResult, permissionsResult] = await Promise.all([
        supabase.rpc("current_member_level"),
        supabase.rpc("current_member_permissions"),
      ]);

      if (cancelled) return;

      if (levelResult.error || permissionsResult.error) {
        setGateError(true);
        return;
      }
      setGateError(false);

      const perms = (permissionsResult.data ?? {}) as PagePermissions;
      const landing = firstAccessibleHref(perms);

      // Not a member, or a member with no page enabled: the dashboard is not
      // theirs to use, so the session goes away with the screen.
      if (!canEnterDashboard(levelResult.data) || !landing) {
        await supabase.auth.signOut();
        setNotAuthorised(true);
        return;
      }

      setPermissions(perms);

      if (!canViewPage(perms, "Dashboard")) {
        router.replace(landing);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [session, supabase, router, gateAttempt]);

  if (loading) {
    return <AuthLoading />;
  }

  if (!session) {
    return (
      <LoginComponent
        initialError={notAuthorised ? NOT_AUTHORISED_MESSAGE : ""}
      />
    );
  }

  if (gateError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-page-bg px-4">
        <p className="text-sm text-ink2 text-center">
          Could not verify your access right now. Check your connection and try again.
        </p>
        <button
          type="button"
          onClick={() => {
            setGateError(false);
            setGateAttempt((a) => a + 1);
          }}
          className="rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white"
        >
          Try again
        </button>
      </div>
    );
  }

  // Still deciding: showing the overview here would flash pages this account
  // may not open.
  if (!permissions || !canViewPage(permissions, "Dashboard")) {
    return <AuthLoading />;
  }

  return (
    <PermissionsProvider permissions={permissions}>
      <AppShell>
        <Dashboard />
      </AppShell>
    </PermissionsProvider>
  );
}
