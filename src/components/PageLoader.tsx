export function PageLoader() {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
        <span className="text-3xl tracking-widest text-primary" style={{ fontFamily: "Bebas Neue" }}>KINOZAL</span>
        <span className="text-xs text-muted-foreground">Yuklanmoqda...</span>
      </div>
    </div>
  );
}
