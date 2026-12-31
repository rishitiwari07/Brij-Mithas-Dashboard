import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LoginComponent from "@/components/LoginComponent";
import { NOT_AUTHORISED_MESSAGE } from "@/lib/messages";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  // The middleware already bounces signed-in users off /login; this keeps the
  // rule true even if the page is rendered outside that path.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/");
  }

  const { reason } = await searchParams;

  return (
    <LoginComponent
      initialError={reason === "unauthorised" ? NOT_AUTHORISED_MESSAGE : ""}
    />
  );
}
