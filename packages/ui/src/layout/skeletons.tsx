import { useTranslations } from "@sosthirbazar/i18n";
import type { ReactNode } from "react";
import { Card, CardContent, CardHeader } from "../elements/card";
import { Skeleton } from "../elements/skeleton";
import { cn } from "../lib/cn";
import {
  AuthLayout,
  DashboardPage,
  DetailsLayout,
  FormLayout,
  ListPage,
  SettingsLayout,
} from "./templates";

/* Deterministic variety: classes are picked by index, never randomly, so server and
   client markup are identical and nothing shifts on hydration. */
const widths = ["w-3/4", "w-1/2", "w-5/6", "w-2/3", "w-1/3", "w-4/5", "w-3/5", "w-2/5"] as const;
const heights = ["h-1/4", "h-2/5", "h-3/5", "h-1/2", "h-4/5", "h-3/4", "h-1/3", "h-2/3"] as const;

const range = (count: number): number[] => Array.from(Array(count).keys());

function pick<T>(list: readonly T[], index: number): T {
  return list[index % list.length] as T;
}

/** A single decorative placeholder. Hidden from assistive technology; calm under reduced motion. */
export function Bone({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <Skeleton
      aria-hidden="true"
      className={cn("motion-reduce:animate-none", className)}
      {...props}
    />
  );
}

/** Wraps a skeleton: busy region plus exactly one polite status text. */
export function SkeletonRegion({ children }: { children: ReactNode }) {
  const t = useTranslations("layout");
  return (
    <div data-slot="page-skeleton" aria-busy="true">
      <p role="status" className="sr-only">
        {t("loadingContent")}
      </p>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ Blocks */

export function PageHeaderSkeleton({ actions = true }: { actions?: boolean }) {
  return (
    <div data-slot="page-header" className="flex min-w-0 flex-col gap-3">
      <div data-slot="page-header-breadcrumbs" className="flex items-center gap-2">
        <Bone className="h-4 w-16" />
        <Bone className="h-4 w-20" />
        <Bone className="h-4 w-24" />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Bone data-slot="page-header-title" className="h-8 w-2/3 sm:w-1/3" />
          <Bone className="h-4 w-full max-w-md" />
        </div>
        {actions ? (
          <div className="flex gap-2">
            <Bone className="h-8 w-24" />
            <Bone className="h-8 w-28" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function StatCardSkeleton({ index = 0 }: { index?: number }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <Bone className={cn("h-4", pick(["w-1/2", "w-2/5", "w-3/5", "w-1/3"], index))} />
          <Bone className="size-5 rounded-md" />
        </div>
        <Bone className={cn("h-8", pick(["w-2/5", "w-1/2", "w-1/3", "w-3/5"], index + 1))} />
        <div className="flex items-center gap-2">
          <Bone className="h-4 w-12" />
          <Bone className="h-3 w-1/3" />
        </div>
      </CardContent>
    </Card>
  );
}

export function ChartSkeleton({ bars = 12 }: { bars?: number }) {
  return (
    <Card>
      <CardHeader className="gap-2">
        <Bone className="h-5 w-1/3" />
        <Bone className="h-4 w-1/2" />
      </CardHeader>
      <CardContent>
        <div className="flex gap-3">
          <div className="flex h-56 flex-col justify-between py-1">
            {[0, 1, 2, 3, 4].map((tick) => (
              <Bone key={tick} className="h-3 w-8" />
            ))}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex h-56 items-end gap-1.5 border-b border-l border-border px-1 sm:gap-2">
              {range(bars).map((i) => (
                <Bone
                  key={i}
                  className={cn("min-w-0 flex-1 rounded-b-none", pick(heights, i * 3 + 1))}
                />
              ))}
            </div>
            <div className="flex justify-between gap-1">
              {range(6).map((i) => (
                <Bone key={i} className="h-3 w-8" />
              ))}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function ListRowsSkeleton({ rows = 5, title = true }: { rows?: number; title?: boolean }) {
  return (
    <Card>
      {title ? (
        <CardHeader className="gap-2">
          <Bone className="h-5 w-2/5" />
          <Bone className="h-4 w-3/5" />
        </CardHeader>
      ) : null}
      <CardContent className="flex flex-col gap-4">
        {range(rows).map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Bone className="size-9 shrink-0 rounded-full" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Bone className={cn("h-4", pick(widths, i))} />
              <Bone className={cn("h-3", pick(widths, i + 4))} />
            </div>
            <Bone className="h-4 w-12 shrink-0" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function TableSkeleton({ rows = 8, columns = 5 }: { rows?: number; columns?: number }) {
  const cell = (c: number) => cn("min-w-0 flex-1", c >= 2 ? "hidden sm:block" : "");
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center gap-4 border-b bg-muted/50 px-4 py-3">
        {range(columns).map((c) => (
          <div key={c} className={cell(c)}>
            <Bone className={cn("h-4", pick(["w-1/2", "w-2/5", "w-3/5", "w-1/3", "w-1/2"], c))} />
          </div>
        ))}
      </div>
      {range(rows).map((r) => (
        <div key={r} className="flex items-center gap-4 border-b px-4 py-3.5 last:border-b-0">
          {range(columns).map((c) => (
            <div key={c} className={cell(c)}>
              <Bone className={cn("h-4", pick(widths, r * 2 + c * 3))} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function FieldSkeleton({
  index = 0,
  textarea = false,
}: {
  index?: number;
  textarea?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Bone className={cn("h-4", pick(["w-1/4", "w-1/3", "w-1/5", "w-2/5"], index))} />
      <Bone className={cn("w-full", textarea ? "h-24" : "h-9")} />
      <Bone className={cn("h-3", pick(["w-2/3", "w-1/2", "w-3/5"], index + 1))} />
    </div>
  );
}

export function FormCardSkeleton({
  fields = 3,
  textarea = false,
}: {
  fields?: number;
  textarea?: boolean;
}) {
  return (
    <Card>
      <CardHeader className="gap-2">
        <Bone className="h-5 w-1/3" />
        <Bone className="h-4 w-1/2" />
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {range(fields).map((i) => (
          <FieldSkeleton key={i} index={i} textarea={textarea && i === fields - 1} />
        ))}
      </CardContent>
    </Card>
  );
}

export function DetailRowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Card>
      <CardHeader className="gap-2">
        <Bone className="h-5 w-1/3" />
      </CardHeader>
      <CardContent className="flex flex-col">
        {range(rows).map((i) => (
          <div
            key={i}
            className="flex flex-col gap-2 border-b py-3 last:border-b-0 sm:flex-row sm:items-center sm:gap-4"
          >
            <Bone className="h-4 w-1/3 sm:w-1/4" />
            <Bone className={cn("h-4", pick(widths, i * 2 + 1))} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/* --------------------------------------------------------- Page skeletons */

export function DashboardPageSkeleton({
  stats = 4,
  recentRows = 5,
}: {
  stats?: number;
  recentRows?: number;
}) {
  return (
    <SkeletonRegion>
      <DashboardPage
        header={<PageHeaderSkeleton />}
        stats={range(stats).map((i) => <StatCardSkeleton key={i} index={i} />)}
        chart={<ChartSkeleton />}
        side={<ListRowsSkeleton rows={4} />}
        recent={<ListRowsSkeleton rows={recentRows} />}
      />
    </SkeletonRegion>
  );
}

export function ListPageSkeleton({ rows = 8, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <SkeletonRegion>
      <ListPage
        header={<PageHeaderSkeleton />}
        toolbar={
          <>
            <Bone className="h-9 w-full sm:w-72" />
            <Bone className="h-9 w-24" />
            <Bone className="h-9 w-24" />
            <Bone className="ms-auto h-9 w-9" />
          </>
        }
        table={<TableSkeleton rows={rows} columns={columns} />}
        pagination={
          <>
            <Bone className="h-4 w-32" />
            <div className="flex gap-2">
              <Bone className="h-8 w-20" />
              <Bone className="h-8 w-8" />
              <Bone className="h-8 w-8" />
              <Bone className="h-8 w-20" />
            </div>
          </>
        }
      />
    </SkeletonRegion>
  );
}

export function DetailsPageSkeleton({ sections = 2 }: { sections?: number }) {
  return (
    <SkeletonRegion>
      <DetailsLayout
        header={<PageHeaderSkeleton />}
        summary={
          <Card>
            <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <Bone className="size-16 shrink-0 rounded-full" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Bone className="h-6 w-1/3" />
                <Bone className="h-4 w-1/2" />
                <div className="flex gap-2">
                  <Bone className="h-5 w-16 rounded-full" />
                  <Bone className="h-5 w-20 rounded-full" />
                </div>
              </div>
            </CardContent>
          </Card>
        }
        aside={
          <>
            <DetailRowsSkeleton rows={4} />
            <ListRowsSkeleton rows={3} />
          </>
        }
      >
        {range(sections).map((i) => (
          <DetailRowsSkeleton key={i} rows={i === 0 ? 6 : 4} />
        ))}
      </DetailsLayout>
    </SkeletonRegion>
  );
}

export function FormPageSkeleton({ sections = 2 }: { sections?: number }) {
  return (
    <SkeletonRegion>
      <FormLayout
        header={<PageHeaderSkeleton actions={false} />}
        aside={<ListRowsSkeleton rows={3} />}
        actions={
          <>
            <Bone className="h-8 w-20" />
            <Bone className="h-8 w-28" />
          </>
        }
      >
        {range(sections).map((i) => (
          <FormCardSkeleton key={i} fields={i === 0 ? 4 : 3} textarea={i === sections - 1} />
        ))}
      </FormLayout>
    </SkeletonRegion>
  );
}

export function AuthPageSkeleton() {
  return (
    <SkeletonRegion>
      <AuthLayout
        brand={<Bone className="h-8 w-32" />}
        header={
          <>
            <Bone className="h-7 w-1/2" />
            <Bone className="h-4 w-3/4" />
          </>
        }
        footer={<Bone className="mx-auto h-4 w-2/3" />}
      >
        <FieldSkeleton index={0} />
        <FieldSkeleton index={1} />
        <Bone className="h-9 w-full" />
      </AuthLayout>
    </SkeletonRegion>
  );
}

export function SettingsPageSkeleton({
  navItems = 5,
  sections = 2,
}: {
  navItems?: number;
  sections?: number;
}) {
  return (
    <SkeletonRegion>
      <SettingsLayout
        header={<PageHeaderSkeleton actions={false} />}
        nav={range(navItems).map((i) => (
          <Bone
            key={i}
            className={cn("h-8 w-28 shrink-0 lg:w-full", i === 0 ? "" : pick(["lg:w-5/6", "lg:w-2/3", "lg:w-3/4"], i))}
          />
        ))}
      >
        {range(sections).map((i) => (
          <FormCardSkeleton key={i} fields={i === 0 ? 3 : 2} />
        ))}
      </SettingsLayout>
    </SkeletonRegion>
  );
}
