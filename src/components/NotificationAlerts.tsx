import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications } from "@/hooks/useNotifications";

export function NotificationAlerts() {
  const { user } = useAuth();
  const { data } = useNotifications();
  const seen = useRef(new Set<string>());
  useEffect(() => { seen.current.clear(); }, [user?.id]);
  useEffect(() => {
    if (!data) return;
    const unseen = data.filter((n) => !n.read && !seen.current.has(n.id));
    data.forEach((n) => seen.current.add(n.id));
    unseen.slice(0, 3).reverse().forEach((n) => {
      toast.warning(n.title, { id: n.id, description: n.body, duration: 7000 });
    });
  }, [data]);
  return null;
}