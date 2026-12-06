"use client";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { disablePush } from "@/lib/push-client";

export default function SignOutButton({
  className = "btn",
}: {
  className?: string;
}) {
  const router = useRouter();
  return (
    <button
      className={className}
      onClick={async () => {
        // This phone should stop getting this person's notifications once they log out.
        await disablePush();
        await createClient().auth.signOut();
        router.replace("/login");
        router.refresh();
      }}
    >
      Log out
    </button>
  );
}
