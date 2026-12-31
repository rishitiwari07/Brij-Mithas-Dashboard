"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Session, SupabaseClient } from "@supabase/supabase-js";

const SupabaseContext = createContext<{
  supabase: SupabaseClient;
  session: Session | null;
  loading: boolean;
} | null>(null);

export function SupabaseProvider({ children }: { children: React.ReactNode }) {
  const [supabase] = useState(() => createClient());
  const [session, setSession] = useState<Session | null>(null);
  // The session is stored in cookies, so the first render cannot know it yet.
  // Without this flag the login screen renders for a moment and then gets
  // replaced by the dashboard — the flash you see on refresh.
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (active) setSession(data.session);
      } finally {
        if (active) setLoading(false);
      }
    })();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  return (
    <SupabaseContext.Provider value={{ supabase, session, loading }}>
      {children}
    </SupabaseContext.Provider>
  );
}

// Shown while the cookie session is being resolved, so neither the login
// screen nor a protected page flashes on refresh.
export function AuthLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-page-bg">
      <span
        role="status"
        aria-label="Loading"
        aria-busy="true"
        className="block h-3.5 w-44 rounded-full skeleton sk-shimmer"
      />
    </div>
  );
}

export function useSupabase() {
  const context = useContext(SupabaseContext);
  if (!context) {
    throw new Error("useSupabase must be used within a SupabaseProvider");
  }
  return context;
}
