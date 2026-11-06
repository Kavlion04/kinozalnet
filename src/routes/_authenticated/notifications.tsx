import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { useNotifications } from "@/hooks/useNotifications";
import { markNotificationsRead } from "@/lib/moderation.functions";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({ meta: [
    { title: "Bildirishnomalar — Kinozal" },
    { name: "description", content: "Kinozal hisobingiz uchun ogohlantirishlar va bildirishnomalar." },
    { property: "og:title", content: "Bildirishnomalar — Kinozal" },
    { property: "og:description", content: "Hisobingiz ogohlantirishlari va yangi bildirishnomalar." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const qc = useQueryClient();
  const notes = useNotifications();
  const mark = useServerFn(markNotificationsRead);
  const mutation = useMutation({ mutationFn: () => mark({}), onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }) });
  return <div className="min-h-screen bg-background"><Navbar /><main className="mx-auto max-w-3xl px-4 py-10">
    <div className="mb-8 flex flex-wrap items-center justify-between gap-4"><h1 className="flex items-center gap-3 text-3xl"><Bell className="size-6 text-primary" />Bildirishnomalar</h1><Button variant="outline" disabled={mutation.isPending || !notes.data?.some((n) => !n.read)} onClick={() => mutation.mutate()}><CheckCheck />O‘qilgan deb belgilash</Button></div>
    {(notes.error || mutation.error) && <p role="alert" className="mb-4 text-sm text-destructive">{(notes.error || mutation.error)?.message}</p>}
    {notes.isPending ? <Loader2 className="size-6 animate-spin text-muted-foreground" /> : !notes.data?.length ? <div className="py-16 text-center"><Bell className="mx-auto mb-4 size-10 text-muted-foreground" /><p className="text-muted-foreground">Bildirishnomalar yo‘q.</p></div> : <ul className="divide-y divide-border">{notes.data.map((n) => <li key={n.id} className="flex items-start gap-3 py-5"><span className={`mt-2 size-2 shrink-0 rounded-full ${n.read ? "bg-muted" : "bg-primary"}`} /><div className="min-w-0"><h2 className="font-semibold">{n.title}</h2><p className="mt-2 break-words text-sm text-muted-foreground">{n.body}</p><time className="mt-3 block text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString("uz-UZ")}</time></div></li>)}</ul>}
  </main></div>;
}