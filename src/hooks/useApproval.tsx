import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export const useApproval = () => {
  const { user } = useAuth();
  const [approved, setApproved] = useState<boolean | null>(null);
  const [blocked, setBlocked] = useState<boolean>(false);

  useEffect(() => {
    if (!user) { setApproved(null); setBlocked(false); return; }
    let cancelled = false;

    const check = async () => {
      const { data } = await supabase
        .from("profiles")
        .select("approved,blocked")
        .eq("user_id", user.id)
        .maybeSingle();
      if (!cancelled) {
        setBlocked(!!data?.blocked);
        setApproved(!!data?.approved && !data?.blocked);
      }
    };

    const heartbeat = async () => {
      await supabase
        .from("profiles")
        .update({ last_seen_at: new Date().toISOString() })
        .eq("user_id", user.id);
    };

    check();
    heartbeat();
    const tCheck = setInterval(check, 15000);
    const tBeat = setInterval(heartbeat, 30000);
    const onVis = () => { if (!document.hidden) heartbeat(); };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelled = true;
      clearInterval(tCheck);
      clearInterval(tBeat);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [user]);

  return { approved, blocked, loading: approved === null };
};
