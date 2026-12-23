import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-control bg-[var(--bg-row-active)]", className)}
      {...props}
    />
  );
}

export { Skeleton };
