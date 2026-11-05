import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Eye, EyeOff, Search, Trash2 } from "lucide-react";
import {
  deleteComment,
  listAllComments,
  setCommentStatus,
  STATUS_LABELS,
  type AdminCommentDTO,
  type CommentStatus,
} from "@/lib/admin.functions";

export function AdminComments() {
  const qc = useQueryClient();
  const load = useServerFn(listAllComments);
  const setStatus = useServerFn(setCommentStatus);
  const del = useServerFn(deleteComment);
  const [q, setQ] = useState("");

  const { data = [], isLoading } = useQuery({
    queryKey: ["admin-comments"],
    queryFn: () => load({}) as Promise<AdminCommentDTO[]>,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-comments"] });
  const statusM = useMutation({
    mutationFn: (v: { comment_id: string; status: CommentStatus }) => setStatus({ data: v }),
    onSuccess: refresh,
  });
  const delM = useMutation({
    mutationFn: (id: string) => del({ data: { comment_id: id } }),
    onSuccess: refresh,
  });

  const t = q.trim().toLowerCase();
  const list = t
    ? data.filter((c) =>
        [c.nickname, c.body, c.movie_title ?? ""].some((x) => x.toLowerCase().includes(t)),
      )
    : data;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Izoh, ism yoki kino"
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm outline-none focus:border-primary"
          />
        </div>
        <p className="text-sm text-muted-foreground">{list.length} ta izoh</p>
      </div>
      {isLoading ? (
        <p className="text-muted-foreground">Yuklanmoqda...</p>
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center text-muted-foreground">
          Izohlar yo'q.
        </div>
      ) : (
        <ul className="space-y-2">
          {list.map((c) => (
            <li key={c.id} className="rounded-xl border border-border bg-card p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{c.nickname}</p>
                  <Link
                    to="/movie/$id"
                    params={{ id: c.movie_id }}
                    className="truncate text-xs text-primary hover:underline"
                  >
                    {c.movie_title ?? "Kino"}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {" "}• {new Date(c.created_at).toLocaleString()}
                  </span>
                </div>
                <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                  {STATUS_LABELS[c.status]}
                  {c.report_count > 0 ? ` • ${c.report_count} shikoyat` : ""}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{c.body}</p>
              <div className="mt-3 flex gap-2">
                <button
                  disabled={statusM.isPending}
                  onClick={() =>
                    statusM.mutate({
                      comment_id: c.id,
                      status: c.status === "hidden" ? "visible" : "hidden",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-accent disabled:opacity-50"
                >
                  {c.status === "hidden" ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  {c.status === "hidden" ? "Ko'rsatish" : "Yashirish"}
                </button>
                <button
                  disabled={delM.isPending}
                  onClick={() => confirm("Izohni o'chirasizmi?") && delM.mutate(c.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> O'chirish
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
