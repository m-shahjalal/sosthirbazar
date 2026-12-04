import { useTranslations } from "@bagdad/i18n";
import { Badge } from "@bagdad/ui/elements/badge";
import { Button, buttonVariants } from "@bagdad/ui/elements/button";
import { Checkbox } from "@bagdad/ui/elements/checkbox";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@bagdad/ui/elements/empty";
import { DropdownMenuItem } from "@bagdad/ui/elements/dropdown-menu";
import { Spinner } from "@bagdad/ui/elements/spinner";
import {
  ListPage,
  ListPageSkeleton,
  PageContainer,
  PageHeader,
} from "@bagdad/ui/layout";
import { toast } from "@bagdad/ui/overlays";
import {
  DataTable,
  type DataTableColumnDef,
  DataTableColumnHeader,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewOptions,
  useDataTable,
} from "@bagdad/ui/table";
import {
  createFileRoute,
  Link,
  redirect,
  useNavigate,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import {
  AlertTriangleIcon,
  BoxIcon,
  DownloadIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  WalletIcon,
  WarehouseIcon,
} from "lucide-react";
import { useMemo, useState } from "react";

import { StockActions } from "../components/inventory/stock-actions";
import {
  LoadError,
  RefreshButton,
  StatCard,
  Thumb,
} from "../components/shared";
import { api, mediaUrl } from "../lib/api";
import { useFormat } from "../lib/format";
import { fetchAllPages, toApiQuery } from "../lib/list-api";
import { createListSearch } from "../lib/list-search";
import { downloadCsv, type StockLevel } from "../lib/stock";

export interface AdminProduct {
  id: string;
  sku: string | null;
  name: string;
  categoryId: string;
  categoryName: string;
  variantCount: number;
  priceMin: number;
  priceMax: number;
  stockTotal: number;
  stockLevel: StockLevel;
  status: string;
  imageUrl: string | null;
}

interface ProductsResponse {
  products: AdminProduct[];
  total: number;
  all: number;
  facets: {
    status: Record<string, number>;
    category: Record<string, number>;
    level: Record<string, number>;
    storefront: Record<string, number>;
  };
  summary: { units: number; value: number; low: number; out: number };
}

const productStatuses = ["active", "draft", "archived"] as const;
const stockLevels = ["in", "low", "out"] as const;

const listSearch = createListSearch({
  sortIds: ["name", "price", "stock"],
  filterIds: ["q", "status", "category", "level"],
});

export const Route = createFileRoute("/products/")({
  staticData: { crumbs: [{ section: "catalog", label: "admin.nav.products" }] },
  validateSearch: listSearch.validateSearch,
  loaderDeps: ({ search }) => ({ search }),
  loader: async ({ deps }) => {
    const query = listSearch.toQuery(deps.search);
    const [result, { categories }] = await Promise.all([
      api.get<ProductsResponse>(`/admin/products?${toApiQuery(query, "q")}`),
      api.get<{ categories: { id: string; name: string }[] }>(
        "/admin/categories",
      ),
    ]);
    const target = listSearch.redirectSearch(query, result.total);
    if (target)
      throw redirect({ to: "/products", search: target, replace: true });
    return { ...result, categories };
  },
  pendingComponent: ListPageSkeleton,
  errorComponent: () => (
    <PageContainer>
      <LoadError />
    </PageContainer>
  ),
  component: ProductsPage,
});

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function ProductsPage() {
  const t = useTranslations("admin.products");
  const inv = useTranslations("admin.inventory");
  const common = useTranslations("admin.common");
  const statusLabel = useTranslations("admin.productStatus");
  const levelLabel = useTranslations("admin.stockLevel");
  const format = useFormat();
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/products/" });
  const router = useRouter();
  const pending = useRouterState({
    select: (state) => state.status === "pending",
  });
  const query = listSearch.toQuery(search);
  const [exporting, setExporting] = useState(false);

  async function exportCsv() {
    setExporting(true);
    try {
      const rows = await fetchAllPages(async (page) => {
        const result = await api.get<ProductsResponse>(
          `/admin/products?${toApiQuery({ ...query, page, pageSize: 100 }, "q")}`,
        );
        return { rows: result.products, total: result.total };
      });
      const header = [
        t("product"),
        "SKU",
        t("variants"),
        t("category"),
        common("status"),
        t("priceFrom"),
        t("priceTo"),
        t("stock"),
        inv("level"),
      ];
      const lines = rows.map((row) =>
        [
          row.name,
          row.sku ?? "",
          row.variantCount,
          row.categoryName,
          row.status,
          row.priceMin,
          row.priceMax,
          row.stockTotal,
          row.stockLevel,
        ]
          .map(csvCell)
          .join(","),
      );
      downloadCsv(
        "products.csv",
        `\uFEFF${[header.map(csvCell).join(","), ...lines].join("\n")}`,
      );
    } catch {
      toast.error(common("saveFailed"));
    } finally {
      setExporting(false);
    }
  }

  const columns = useMemo<DataTableColumnDef<AdminProduct>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <Checkbox
            checked={table.getIsAllPageRowsSelected()}
            indeterminate={
              table.getIsSomePageRowsSelected() &&
              !table.getIsAllPageRowsSelected()
            }
            onCheckedChange={(value) =>
              table.toggleAllPageRowsSelected(!!value)
            }
            aria-label="Select all"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label={`Select ${row.original.name}`}
          />
        ),
        enableSorting: false,
        enableHiding: false,
      },
      {
        id: "name",
        meta: { label: t("product") },
        accessorKey: "name",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t("product")} />
        ),
        enableSorting: true,
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-3">
            <Thumb
              src={mediaUrl(row.original.imageUrl)}
              icon={BoxIcon}
              label={t("noImage")}
            />
            <div className="flex min-w-0 flex-col">
              <Link
                to="/products/$productId"
                params={{ productId: row.original.id }}
                className="truncate font-medium hover:underline"
              >
                {row.original.name}
              </Link>
              <span className="truncate font-mono text-xs text-muted-foreground">
                {row.original.sku ?? t("singleVariant")}
              </span>
            </div>
          </div>
        ),
      },
      {
        id: "category",
        meta: { label: t("category") },
        accessorKey: "categoryName",
        header: t("category"),
        enableSorting: false,
        cell: ({ row }) => (
          <Badge variant="outline" className="font-normal">
            {row.original.categoryName}
          </Badge>
        ),
      },
      {
        id: "type",
        meta: { label: t("type") },
        accessorKey: "variantCount",
        header: t("type"),
        enableSorting: false,
        cell: ({ row }) => (
          <Badge
            variant="secondary"
            className="px-2.5 py-1 text-xs font-normal"
          >
            {row.original.variantCount > 1
              ? t("typeVariable")
              : t("typeSimple")}
          </Badge>
        ),
      },
      {
        id: "price",
        meta: { label: t("price") },
        accessorKey: "priceMin",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t("price")} />
        ),
        enableSorting: true,
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-medium tabular-nums">
            {row.original.priceMin === row.original.priceMax
              ? format.money(row.original.priceMin)
              : `${format.money(row.original.priceMin)} - ${format.money(row.original.priceMax)}`}
          </span>
        ),
      },
      {
        id: "stock",
        meta: { label: t("stock") },
        accessorKey: "stockTotal",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t("stock")} />
        ),
        enableSorting: true,
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-medium tabular-nums">
            {format.number(row.original.stockTotal)}
          </span>
        ),
      },
      {
        id: "status",
        meta: { label: common("status") },
        accessorKey: "status",
        header: common("status"),
        enableSorting: false,
        cell: ({ row }) =>
          row.original.status === "active" ? (
            <StockStatusCell product={row.original} />
          ) : (
            <ProductStatusBadge status={row.original.status} />
          ),
      },
      {
        id: "actions",
        meta: { label: common("actions") },
        header: () => <span className="sr-only">{common("actions")}</span>,
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <Link
              to="/products/$productId/edit"
              params={{ productId: row.original.id }}
              className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
              aria-label={`${common("edit")}: ${row.original.name}`}
              title={common("edit")}
            >
              <PencilIcon className="size-4" aria-hidden="true" />
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-destructive"
              aria-label={`${common("delete")}: ${row.original.name}`}
              title={common("delete")}
              onClick={() =>
                toast.info(`${common("delete")}: ${row.original.name}`)
              }
            >
              <Trash2Icon className="size-4" aria-hidden="true" />
            </Button>
          </div>
        ),
      },
    ],
    [t, common, format],
  );

  const tableApi = useDataTable({
    columns,
    rows: data.products,
    total: data.total,
    query,
    pending,
    getRowId: (row) => row.id,
    onQueryChange: (next) =>
      void navigate({ search: listSearch.toSearch(next) }),
  });

  const addButton = (
    <Link to="/products/new" className={buttonVariants()}>
      <PlusIcon aria-hidden="true" />
      {t("add")}
    </Link>
  );

  return (
    <ListPage
      header={
        <PageHeader
          title={t("title")}
          description={t("description", { count: data.all })}
          actions={
            <>
              <RefreshButton />
              {data.all > 0 ? (
                <StockActions onDone={() => router.invalidate()}>
                  <DropdownMenuItem
                    disabled={exporting || data.total === 0}
                    onClick={() => void exportCsv()}
                  >
                    {exporting ? (
                      <Spinner />
                    ) : (
                      <DownloadIcon aria-hidden="true" />
                    )}
                    {inv("export")}
                  </DropdownMenuItem>
                </StockActions>
              ) : null}
              {addButton}
            </>
          }
        />
      }
      toolbar={
        data.all > 0 ? (
          <div className="grid w-full gap-4">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label={inv("skus")}
                value={format.number(data.all)}
                icon={BoxIcon}
              />
              <StatCard
                label={inv("units")}
                value={format.number(data.summary.units)}
                icon={WarehouseIcon}
              />
              <StatCard
                label={inv("value")}
                value={format.money(data.summary.value)}
                icon={WalletIcon}
              />
              <StatCard
                label={inv("alerts")}
                value={inv("alertsValue", {
                  low: data.summary.low,
                  out: data.summary.out,
                })}
                icon={AlertTriangleIcon}
                tone={
                  data.summary.low + data.summary.out > 0
                    ? "warning"
                    : "default"
                }
              />
            </div>
            <DataTableToolbar
              api={tableApi}
              searchId="q"
              searchLabel={t("search")}
              searchPlaceholder={t("search")}
              filters={[
                {
                  id: "status",
                  label: common("status"),
                  multiple: true,
                  options: productStatuses.map((value) => ({
                    value,
                    label: statusLabel(value),
                    count: data.facets.status[value] ?? 0,
                  })),
                },
                {
                  id: "category",
                  label: t("category"),
                  multiple: true,
                  options: data.categories.map((category) => ({
                    value: category.id,
                    label: category.name,
                    count: data.facets.category[category.id] ?? 0,
                  })),
                },
                {
                  id: "level",
                  label: inv("level"),
                  multiple: true,
                  options: stockLevels.map((value) => ({
                    value,
                    label: levelLabel(value),
                    count: data.facets.level[value] ?? 0,
                  })),
                },
              ]}
            >
              <DataTableViewOptions table={tableApi.table} />
            </DataTableToolbar>
          </div>
        ) : null
      }
      table={
        data.all > 0 ? (
          <DataTable
            api={tableApi}
            label={t("tableLabel")}
            loading={pending}
            onRetry={() => void router.invalidate()}
          />
        ) : (
          <Empty className="min-h-80 border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BoxIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>{t("empty")}</EmptyTitle>
              <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>{addButton}</EmptyContent>
          </Empty>
        )
      }
      pagination={data.all > 0 ? <DataTablePagination api={tableApi} /> : null}
    />
  );
}

const stockBadgeClass: Record<StockLevel, string> = {
  in: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  low: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-400",
  out: "",
};

function StockStatusCell({ product }: { product: AdminProduct }) {
  const levelLabel = useTranslations("admin.stockLevel");
  const level = product.stockLevel;
  return (
    <Badge
      variant={level === "out" ? "destructive" : "outline"}
      className={`px-2.5 py-1 ${stockBadgeClass[level]}`}
    >
      {levelLabel(level)}
    </Badge>
  );
}

export function ProductStatusBadge({ status }: { status: string }) {
  const t = useTranslations("admin.productStatus");
  const known = (productStatuses as readonly string[]).includes(status);
  return (
    <Badge
      className="px-2.5 py-1"
      variant={
        status === "active"
          ? "secondary"
          : status === "archived"
            ? "destructive"
            : "outline"
      }
    >
      {known ? t(status as (typeof productStatuses)[number]) : status}
    </Badge>
  );
}
