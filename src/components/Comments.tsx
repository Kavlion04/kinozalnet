import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Flag, MessageSquare, X } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { postComment, getMyCommentStatus } from "@/lib/moderation.functions";
import { listComments, type CommentDTO } from "@/lib/movies.functions";
import { reportComment, REPORT_REASONS } from "@/lib/admin.functions";
import { useHiddenComments } from "@/lib/playlists";
import { useAuth } from "@/hooks/useAuth";
import { getMyProfile } from "@/lib/user-data.functions";

export function Comments({ movieId }: { movieId: string }) {
  const qc = useQueryClient();
  const list = useServerFn(listComments);
  const add = useServerFn(postComment);
  const statusFn = useServerFn(getMyCommentStatus);
  const report = useServerFn(reportComment);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { hidden, hide } = useHiddenComments();
  const { user } = useAuth();
  const status = useQuery({ queryKey: ["comment-status", user?.id], queryFn: () => statusFn({}), enabled: !!user, refetchInterval: 15_000, refetchIntervalInBackground: false });
  const profileFn = useServerFn(getMyProfile);
  const { data: profile } = useQuery({
    queryKey: ["my-profile", user?.id],
    queryFn: () => profileFn({}),
    enabled: !!user,
  });
  const accountName = user
    ? (profile?.tag ? `@${profile.tag}` : null) ||
      profile?.display_name ||
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split("@")[0] ||
      ""
    : "";

  const [reportFor, setReportFor] = useState<CommentDTO | null>(null);
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [reportedIds, setReportedIds] = useState<string[]>([]);

  const { data: comments = [] } = useQuery({
    queryKey: ["comments", movieId],
    queryFn: () => list({ data: { movie_id: movieId } }) as Promise<CommentDTO[]>,
  });

  const mutation = useMutation({
    mutationFn: () =>
      add({ data: { movie_id: movieId, body: body.trim() } }),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["comment-status"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["comment-offenders"] });
      if (!result.ok) {
        const message = result.blocked ? "3 ta ogohlantirish: siz uchun izoh yozish bloklangan." : `Haqoratli izoh yuborilmadi. Ogohlantirish ${result.strikes}/3.`;
        setError(message);
        // The stored notification displays the same warning at the top.
        return;
      }
      setBody(""); setError(null);
      toast.success("Izoh yuborildi");
      qc.invalidateQueries({ queryKey: ["comments", movieId] });
    },
    onError: (e: Error) => setError(e.message),
  });

  const reportMutation = useMutation({
    mutationFn: (v: { comment_id: string; reason: string; details: string | null }) =>
      report({ data: v }),
    onSuccess: (_d, v) => {
      setReportedIds((p) => [...p, v.comment_id]);
      setReportFor(null);
      setDetails("");
      qc.invalidateQueries({ queryKey: ["comments", movieId] });
    },
  });

  return (
    <div className="mt-12">
      <h2 className="mb-4 flex items-center gap-2 text-2xl">
        <MessageSquare className="h-6 w-6" /> Izohlar
        <span className="text-sm text-muted-foreground">({comments.length})</span>
      </h2>

      {!user ? <Button asChild variant="outline"><Link to="/auth">Izoh yozish uchun kiring</Link></Button> : status.data?.blocked ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">3 marta haqorat ishlatilgani uchun izoh yozish bloklangan.</p> : <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!body.trim() || !status.data || status.data.blocked) return;
          mutation.mutate();
        }}
        className="rounded-2xl border border-border bg-card p-4"
      >
        {accountName && (
          <p className="mb-3 text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{accountName}</span> nomidan yozasiz
          </p>
        )}
        <div className="grid gap-3">
          <textarea
            required
            rows={3}
            maxLength={2000}
            placeholder="Fikringizni yozing..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
          />
        </div>
        {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
        {status.error && <p role="alert" className="mt-2 text-sm text-destructive">{status.error.message}</p>}
        {!!status.data?.strikes && <p className="mt-2 text-sm text-destructive">Ogohlantirishlar: {status.data.strikes}/3</p>}
        <div className="mt-3 flex justify-end">
          <Button
            type="submit"
            disabled={mutation.isPending || !status.data}
          >
            {mutation.isPending ? "Yuborilmoqda..." : "Yuborish"}
          </Button>
        </div>
      </form>}

      <ul className="mt-6 space-y-3">
        {comments
          .filter((c) => !hidden.includes(c.id))
          .map((c) => (
            <li key={c.id} className="rounded-xl border border-border bg-card/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">{c.nickname}</p>
                <div className="flex items-center gap-2">
                  <p className="text-xs text-muted-foreground">
                    {new Date(c.created_at).toLocaleString()}
                  </p>
                  {reportedIds.includes(c.id) ? (
                    <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                      Shikoyat yuborildi
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReportFor(c);
                        setReason(REPORT_REASONS[0]);
                        setDetails("");
                      }}
                      className="rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      aria-label="Shikoyat qilish"
                      title="Shikoyat qilish"
                    >
                      <Flag className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{c.body}</p>
            </li>
          ))}
        {comments.length === 0 && (
          <li className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Hali izohlar yo'q. Birinchi bo'ling!
          </li>
        )}
      </ul>

      {reportFor && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-semibold">Shikoyat qilish</h3>
                <p className="text-xs text-muted-foreground">
                  "{reportFor.nickname}" izohi moderatorga yuboriladi.
                </p>
              </div>
              <button
                onClick={() => setReportFor(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-accent"
                aria-label="Yopish"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {REPORT_REASONS.map((r) => (
                <label
                  key={r}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                    reason === r ? "border-primary bg-primary/10" : "border-border"
                  }`}
                >
                  <input
                    type="radio"
                    name="reason"
                    checked={reason === r}
                    onChange={() => setReason(r)}
                    className="accent-primary"
                  />
                  {r}
                </label>
              ))}
            </div>

            <textarea
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Qo'shimcha izoh (ixtiyoriy)"
              className="mt-3 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  hide(reportFor.id);
                  setReportFor(null);
                }}
                className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-accent"
              >
                Faqat yashirish
              </button>
              <button
                disabled={reportMutation.isPending}
                onClick={() =>
                  reportMutation.mutate({
                    comment_id: reportFor.id,
                    reason,
                    details: details.trim() || null,
                  })
                }
                className="rounded-lg bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground hover:opacity-90 disabled:opacity-50"
              >
                {reportMutation.isPending ? "Yuborilmoqda..." : "Yuborish"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
