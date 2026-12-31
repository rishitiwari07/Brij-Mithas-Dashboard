"use client";

import { type ReactNode, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { SkeletonPage } from "@/components/ui/States";

export default function ProtectedLayoutClient({
  children,
}: {
  children: ReactNode;
}) {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  return <AppShell>{hydrated ? children : <SkeletonPage />}</AppShell>;
}