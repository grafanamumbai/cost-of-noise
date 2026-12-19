interface LoadingSkeletonProps {
  rows?: number;
  variant?: "card" | "table";
}

export function LoadingSkeleton({ rows = 3, variant = "card" }: LoadingSkeletonProps) {
  if (variant === "table") {
    return (
      <div className="p-4 space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-9 w-full rounded kp-skeleton" />
        ))}
      </div>
    );
  }

  return (
    <div className="kp-card p-4 space-y-3">
      <div className="h-3 w-28 rounded kp-skeleton" />
      <div className="h-6 w-36 rounded kp-skeleton" />
      <div className="h-3 w-44 rounded kp-skeleton" />
    </div>
  );
}
