import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Trash2, ShieldAlert, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { addBannedWords, listBannedWords, listOffenders, removeBannedWord, unblockCommentUser } from "@/lib/moderation.functions";

export function AdminProfanity() {
  const qc = useQueryClient();
  const list = useServerFn(listBannedWords);
  const offendersFn = useServerFn(listOffenders);
  const add = useServerFn(addBannedWords);
  const remove = useServerFn(removeBannedWord);
  const unblock = useServerFn(unblockCommentUser);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const words = useQuery({ queryKey: ["banned-words"], queryFn: () => list({}) });
  const offenders = useQuery({ queryKey: ["comment-offenders"], queryFn: () => offendersFn({}), refetchInterval: 30_000 });
  const addMutation = useMutation({
    mutationFn: (values: string[]) => add({ data: { words: values } }),
    onSuccess: () => { setText(""); qc.invalidateQueries({ queryKey: ["banned-words"] }); },
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["banned-words"] }),
  });
  const unblockMutation = useMutation({
    mutationFn: (user_id: string) => unblock({ data: { user_id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["comment-offenders"] });
      qc.invalidateQueries({ queryKey: ["comment-status"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("Izoh yozish qayta ochildi");
    },
  });
  const error = words.error || offenders.error || addMutation.error || deleteMutation.error || unblockMutation.error;
  return <section className="space-y-8">
    <header className="flex items-center gap-3"><ShieldAlert className="size-6 text-destructive" /><h2 className="text-2xl">Haqorat</h2></header>
    {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
    <form onSubmit={(e) => {
      e.preventDefault();
      const values = text.split(/[,\n]/).map((w) => w.trim()).filter(Boolean);
      if (values.length) addMutation.mutate(values);
    }} className="space-y-3">
      <label htmlFor="banned-words" className="text-sm font-medium">Taqiqlangan so‘zlar</label>
      <textarea id="banned-words" value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={12000} required placeholder="So‘z yoki ibora, har birini yangi qatorda" className="w-full rounded-lg border border-input bg-background p-3 text-sm" />
      <Button type="submit" disabled={addMutation.isPending || !text.trim()}><Plus />Qo‘shish</Button>
    </form>
    <div className="space-y-3">
      <input aria-label="Taqiqlangan so‘zlarni qidirish" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="So‘zni qidirish..." className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" />
      {words.isPending ? <Loader2 className="size-5 animate-spin text-muted-foreground" /> : <ul className="flex flex-wrap gap-2">
        {(words.data ?? []).filter((w) => w.word.includes(search.toLowerCase())).map((w) => <li key={w.id} className="flex items-center gap-1 rounded-md border border-border bg-secondary px-3 py-1"><span className="break-all text-sm">{w.word}</span><Button variant="ghost" size="icon" aria-label={`${w.word} so‘zini o‘chirish`} title="O‘chirish" disabled={deleteMutation.isPending} onClick={() => deleteMutation.mutate(w.id)}><Trash2 className="text-destructive" /></Button></li>)}
      </ul>}
    </div>
    <div>
      <h3 className="mb-4 text-xl">Ogohlantirilgan foydalanuvchilar</h3>
      {offenders.isPending ? <Loader2 className="size-5 animate-spin" /> : !offenders.data?.length ? <p className="text-sm text-muted-foreground">Haqorat holatlari yo‘q.</p> : <ul className="divide-y divide-border">
        {offenders.data.map((o) => <li key={o.user_id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-medium">{o.name || "Foydalanuvchi"}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(o.last).toLocaleString("uz-UZ")}</p></div><div className="flex flex-wrap items-center gap-2"><span className={`rounded-md px-3 py-1 text-sm ${o.strikes >= 3 ? "bg-destructive/10 text-destructive" : "bg-secondary text-foreground"}`}>{o.strikes >= 3 ? "Izoh yozish bloklangan" : "Ogohlantirish"} · {o.strikes}/3</span><Button variant="outline" disabled={unblockMutation.isPending} onClick={() => { if (window.confirm(`${o.name || "Foydalanuvchi"} uchun ogohlantirishlar bekor qilinsinmi?`)) unblockMutation.mutate(o.user_id); }}><ShieldCheck />{unblockMutation.isPending && unblockMutation.variables === o.user_id ? "Ochilyapti..." : o.strikes >= 3 ? "Blokdan chiqarish" : "Ogohlantirishni bekor qilish"}</Button></div></li>)}
      </ul>}
    </div>
  </section>;
}