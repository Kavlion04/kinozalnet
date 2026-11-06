import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/useAuth";
import { listMyNotifications } from "@/lib/moderation.functions";

export function useNotifications() {
  const { user } = useAuth();
  const list = useServerFn(listMyNotifications);
  return useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: () => list({}),
    enabled: !!user,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    staleTime: 15_000,
  });
}