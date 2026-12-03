import { Badge } from "@sosthirbazar/ui/elements/badge";
import { Button } from "@sosthirbazar/ui/elements/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@sosthirbazar/ui/elements/card";
import { Input } from "@sosthirbazar/ui/elements/input";
import { Label } from "@sosthirbazar/ui/elements/label";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@sosthirbazar/ui/elements/table";
import {
  AdminLayout,
  AuthPage,
  AuthPageSkeleton,
  DashboardPage,
  DashboardPageSkeleton,
  DetailsPage,
  DetailsPageSkeleton,
  EmptyPageState,
  ErrorState,
  ForbiddenState,
  FormPage,
  FormPageSkeleton,
  GlobalLoader,
  type LinkProps,
  ListPage,
  ListPageSkeleton,
  type NavConfig,
  NotFoundState,
  PageHeader,
  type PageHeaderProps,
  PageSection,
  SettingsPage,
  SettingsPageSkeleton,
  TopProgress,
} from "@sosthirbazar/ui/layout";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import type { Section } from "./types";

/* ------------------------------------------------------------ Shared setup */

/** Anchor props without explicit `undefined`, which the router link rejects. */
type Defined<T> = { [K in keyof T]?: Exclude<T[K], undefined> };

/** Every nav item points at a showcase section: `/layout-list` opens `?section=layout-list`. */
function renderLink(item: { href?: string | undefined }, props: LinkProps) {
  const { href: _href, ...rest } = props;
  const section = (item.href ?? "/").replace(/^\//, "");
  return <Link {...(rest as Defined<typeof rest>)} to="/dev/ui" search={{ section }} />;
}

const nav: NavConfig = [
  {
    id: "templates",
    label: "Templates",
    items: [
      {
        id: "layout-dashboard",
        label: "Dashboard",
        href: "/layout-dashboard",
      },
      {
        id: "pages",
        label: "Pages",
        href: "/layout-list",
        children: [
          { id: "layout-list", label: "List", href: "/layout-list" },
          { id: "layout-details", label: "Details", href: "/layout-details" },
          { id: "layout-form", label: "Form", href: "/layout-form" },
          { id: "layout-settings", label: "Settings", href: "/layout-settings" },
        ],
      },
      {
        id: "audit",
        label: "Audit log",
        href: "/layout-audit",
        permission: "audit.read",
      },
    ],
  },
  {
    id: "loading",
    label: "Loading",
    items: [
      {
        id: "skeletons",
        label: "Skeletons",
        children: [
          { id: "skeleton-dashboard", label: "Dashboard", href: "/skeleton-dashboard" },
          { id: "skeleton-list", label: "List", href: "/skeleton-list" },
          { id: "skeleton-details", label: "Details", href: "/skeleton-details" },
          { id: "skeleton-form", label: "Form", href: "/skeleton-form" },
          { id: "skeleton-settings", label: "Settings", href: "/skeleton-settings" },
          { id: "skeleton-private", label: "Private", href: "/skeleton-private", permission: "x" },
        ],
      },
    ],
  },
];

/** The demo user may read everything except the audit log. */
const can = (permission: string) => permission !== "audit.read" && permission !== "x";

function Shell({ current, children }: { current: string; children: ReactNode }) {
  return (
    <AdminLayout
      nav={nav}
      currentPath={`/${current}`}
      renderLink={renderLink}
      can={can}
      brand={<span className="px-2 font-semibold">Acme Admin</span>}
      userMenu={<span className="px-2 text-sm">Ada Lovelace</span>}
    >
      {children}
    </AdminLayout>
  );
}

const crumbs = (title: string): NonNullable<PageHeaderProps["breadcrumbs"]> => [
  { label: "Home", href: "/layout-dashboard" },
  { label: title },
];

/* ---------------------------------------------------------------- Dashboard */

const stats = [
  { label: "Revenue", value: "$48,200", note: "+4.2% from last month" },
  { label: "Orders", value: "1,284", note: "+36 this week" },
  { label: "Customers", value: "892", note: "12 new today" },
  { label: "Refunds", value: "14", note: "2 awaiting review" },
];
const bars = [
  { month: "Jan", height: 40 },
  { month: "Feb", height: 55 },
  { month: "Mar", height: 48 },
  { month: "Apr", height: 70 },
  { month: "May", height: 62 },
  { month: "Jun", height: 80 },
  { month: "Jul", height: 75 },
  { month: "Aug", height: 90 },
  { month: "Sep", height: 66 },
  { month: "Oct", height: 84 },
  { month: "Nov", height: 72 },
  { month: "Dec", height: 95 },
];

const orders = [
  { id: "ORD-1001", customer: "Ada Lovelace", status: "Paid", total: "$120.00" },
  { id: "ORD-1002", customer: "Alan Turing", status: "Pending", total: "$75.50" },
  { id: "ORD-1003", customer: "Grace Hopper", status: "Shipped", total: "$310.00" },
  { id: "ORD-1004", customer: "Katherine Johnson", status: "Paid", total: "$42.25" },
  { id: "ORD-1005", customer: "Linus Torvalds", status: "Refunded", total: "$18.00" },
  { id: "ORD-1006", customer: "Margaret Hamilton", status: "Pending", total: "$205.90" },
];

function OrdersTable({ caption }: { caption: string }) {
  return (
    <Table>
      <TableCaption className="sr-only">{caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Order</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-end">Total</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {orders.map((order) => (
          <TableRow key={order.id}>
            <TableCell className="font-medium">{order.id}</TableCell>
            <TableCell>{order.customer}</TableCell>
            <TableCell>
              <Badge variant={order.status === "Refunded" ? "outline" : "secondary"}>
                {order.status}
              </Badge>
            </TableCell>
            <TableCell className="text-end tabular-nums">{order.total}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function DashboardDemo() {
  return (
    <Shell current="layout-dashboard">
      <DashboardPage
        header={
          <PageHeader
            title="Dashboard"
            description="A summary of store activity."
            breadcrumbs={[{ label: "Home" }]}
            renderLink={renderLink}
            actions={<Button>Download report</Button>}
          />
        }
        stats={stats.map((stat) => (
          <Card key={stat.label}>
            <CardHeader>
              <CardDescription>{stat.label}</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{stat.value}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-sm">{stat.note}</CardContent>
          </Card>
        ))}
        chart={
          <Card>
            <CardHeader>
              <CardTitle>Monthly revenue</CardTitle>
              <CardDescription>Revenue by month, in thousands of dollars.</CardDescription>
            </CardHeader>
            <CardContent>
              <div
                role="img"
                aria-label="Bar chart of monthly revenue rising from 40 in January to 95 in December"
                className="flex h-48 items-end gap-1 sm:gap-2"
              >
                {bars.map(({ month, height }) => (
                  <div key={month} className="flex flex-1 flex-col">
                    <div
                      aria-hidden="true"
                      className="rounded-t bg-primary"
                      style={{ height: `${height * 1.6}px` }}
                    />
                    <span
                      aria-hidden="true"
                      className="mt-1 text-center text-muted-foreground text-xs"
                    >
                      {month.slice(0, 1)}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        }
        side={
          <Card>
            <CardHeader>
              <CardTitle>Top products</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="grid gap-3 text-sm">
                {["Notebook", "Desk lamp", "Water bottle", "Backpack"].map((name, index) => (
                  <li key={name} className="flex justify-between gap-2">
                    <span>{name}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {240 - index * 47} sold
                    </span>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        }
        recent={
          <Card>
            <CardHeader>
              <CardTitle>Recent orders</CardTitle>
            </CardHeader>
            <CardContent>
              <OrdersTable caption="Recent orders" />
            </CardContent>
          </Card>
        }
      />
    </Shell>
  );
}

/* --------------------------------------------------------------------- List */

function ListDemo() {
  const [query, setQuery] = useState("");
  const rows = orders.filter(({ customer }) =>
    customer.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <Shell current="layout-list">
      <ListPage
        header={
          <PageHeader
            title="Orders"
            description="Every order placed in the last 30 days."
            breadcrumbs={crumbs("Orders")}
            renderLink={renderLink}
            actions={<Button>New order</Button>}
          />
        }
        toolbar={
          <div className="grid w-full max-w-sm gap-1.5">
            <Label htmlFor="list-search">Search customers</Label>
            <Input
              id="list-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        }
        table={
          rows.length > 0 ? <OrdersTable caption="Orders" /> : <EmptyPageState headingLevel={2} />
        }
        pagination={
          <>
            <p className="text-muted-foreground text-sm" role="status">
              Showing {rows.length} of {orders.length} orders
            </p>
            <div className="flex gap-2">
              <Button variant="outline" disabled>
                Previous
              </Button>
              <Button variant="outline" disabled>
                Next
              </Button>
            </div>
          </>
        }
      />
    </Shell>
  );
}

/* ------------------------------------------------------------------ Details */

function DetailsDemo() {
  return (
    <Shell current="layout-details">
      <DetailsPage
        header={
          <PageHeader
            title="Order ORD-1003"
            description="Placed by Grace Hopper."
            breadcrumbs={[
              { label: "Home", href: "/layout-dashboard" },
              { label: "Orders", href: "/layout-list" },
              { label: "ORD-1003" },
            ]}
            back={{ href: "/layout-list", label: "Back to orders" }}
            renderLink={renderLink}
            actions={
              <>
                <Button variant="outline">Print</Button>
                <Button>Mark as shipped</Button>
              </>
            }
          />
        }
        summary={
          <Card>
            <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-2 text-sm">
              <span>
                Status <Badge variant="secondary">Shipped</Badge>
              </span>
              <span>
                Total <strong className="tabular-nums">$310.00</strong>
              </span>
              <span>Items 3</span>
            </CardContent>
          </Card>
        }
        aside={
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1 text-sm">
              <span>Grace Hopper</span>
              <span className="text-muted-foreground wrap-break-word">grace@example.com</span>
            </CardContent>
          </Card>
        }
      >
        <PageSection title="Items" description="What was ordered.">
          <Card>
            <CardContent>
              <ul className="grid gap-3 text-sm">
                {[
                  ["Notebook", "2 x $20.00"],
                  ["Desk lamp", "1 x $45.00"],
                  ["Backpack", "1 x $225.00"],
                ].map(([name, price]) => (
                  <li key={name} className="flex justify-between gap-2">
                    <span>{name}</span>
                    <span className="tabular-nums">{price}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </PageSection>
        <PageSection title="Shipping" description="Delivery address and carrier.">
          <Card>
            <CardContent className="text-sm">12 Example Street, Sampletown</CardContent>
          </Card>
        </PageSection>
      </DetailsPage>
    </Shell>
  );
}

/* --------------------------------------------------------------------- Form */

function FormDemo() {
  return (
    <Shell current="layout-form">
      <FormPage
        header={
          <PageHeader
            title="New product"
            description="Fields marked required must be filled in."
            breadcrumbs={crumbs("New product")}
            renderLink={renderLink}
          />
        }
        formProps={{ onSubmit: (event) => event.preventDefault() }}
        aside={
          <Card>
            <CardHeader>
              <CardTitle>Tips</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-sm">
              Use a short, descriptive name. Prices are in US dollars.
            </CardContent>
          </Card>
        }
        actions={
          <>
            <Button type="button" variant="outline">
              Cancel
            </Button>
            <Button type="submit">Save product</Button>
          </>
        }
      >
        <PageSection title="General">
          <Card>
            <CardContent className="grid gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="layout-form-name">Name (required)</Label>
                <Input id="layout-form-name" name="name" required autoComplete="off" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="layout-form-sku">SKU</Label>
                <Input id="layout-form-sku" name="sku" autoComplete="off" />
              </div>
            </CardContent>
          </Card>
        </PageSection>
        <PageSection title="Pricing">
          <Card>
            <CardContent className="grid gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="layout-form-price">Price</Label>
                <Input id="layout-form-price" name="price" inputMode="decimal" autoComplete="off" />
              </div>
            </CardContent>
          </Card>
        </PageSection>
      </FormPage>
    </Shell>
  );
}

/* ----------------------------------------------------------------- Settings */

const settingsLinks = [
  { id: "settings-profile", label: "Profile" },
  { id: "settings-notifications", label: "Notifications" },
];

function SettingsDemo() {
  return (
    <Shell current="layout-settings">
      <SettingsPage
        header={
          <PageHeader
            title="Settings"
            description="Manage your account."
            breadcrumbs={crumbs("Settings")}
            renderLink={renderLink}
          />
        }
        nav={settingsLinks.map(({ id, label }) => (
          <a
            key={id}
            href={`#${id}`}
            className="rounded-md px-3 py-2 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            {label}
          </a>
        ))}
      >
        <div id="settings-profile" className="scroll-mt-20">
          <PageSection title="Profile" description="Shown to other team members.">
            <Card>
              <CardContent className="grid gap-4">
                <div className="grid gap-1.5">
                  <Label htmlFor="layout-settings-name">Display name</Label>
                  <Input
                    id="layout-settings-name"
                    defaultValue="Ada Lovelace"
                    autoComplete="name"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="layout-settings-email">Email</Label>
                  <Input
                    id="layout-settings-email"
                    type="email"
                    defaultValue="ada@example.com"
                    autoComplete="email"
                  />
                </div>
              </CardContent>
            </Card>
          </PageSection>
        </div>
        <div id="settings-notifications" className="scroll-mt-20">
          <PageSection title="Notifications" description="Choose what you hear about.">
            <Card>
              <CardContent className="text-sm">Weekly summary emails are turned on.</CardContent>
            </Card>
          </PageSection>
        </div>
      </SettingsPage>
    </Shell>
  );
}

/* --------------------------------------------------------------------- Auth */

function AuthDemo() {
  return (
    <AuthPage
      brand={<span className="font-semibold text-lg">Acme Admin</span>}
      title="Sign in"
      description="Enter your details to continue."
      footer={
        <>
          Need help?{" "}
          <Link
            to="/dev/ui"
            search={{ section: "layout-dashboard" }}
            className="text-foreground underline underline-offset-4"
          >
            Back to the dashboard
          </Link>
        </>
      }
    >
      <form className="grid gap-4" onSubmit={(event) => event.preventDefault()}>
        <div className="grid gap-1.5">
          <Label htmlFor="layout-auth-email">Email</Label>
          <Input id="layout-auth-email" type="email" autoComplete="email" required />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="layout-auth-password">Password</Label>
          <Input
            id="layout-auth-password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        <Button type="submit">Sign in</Button>
      </form>
    </AuthPage>
  );
}

/* ------------------------------------------------------------------- States */

function StatesDemo() {
  const [retries, setRetries] = useState(0);
  const home = (
    <Button
      variant="outline"
      nativeButton={false}
      render={<Link to="/dev/ui" search={{ section: "layout-dashboard" }} />}
    >
      Go to dashboard
    </Button>
  );
  return (
    <div className="grid min-w-0 gap-6">
      <ForbiddenState headingLevel={2} action={home} />
      <NotFoundState headingLevel={2} action={home} />
      <ErrorState
        headingLevel={2}
        reference="ERR-2041"
        onRetry={() => setRetries((count) => count + 1)}
      />
      <p role="status" className="text-muted-foreground text-sm">
        Retries: {retries}
      </p>
      <EmptyPageState headingLevel={2} />
    </div>
  );
}

/* ------------------------------------------------------------------ Loaders */

function LoadersDemo() {
  const [progress, setProgress] = useState(false);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setLoading(false), 1000);
    return () => clearTimeout(timer);
  }, [loading]);
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" aria-pressed={progress} onClick={() => setProgress((on) => !on)}>
        Top progress: {progress ? "on" : "off"}
      </Button>
      <Button onClick={() => setLoading(true)}>Show global loader for 1 second</Button>
      <TopProgress active={progress} />
      {loading ? <GlobalLoader delay={0} /> : null}
    </div>
  );
}

/* ----------------------------------------------------------------- Sections */

function skeleton(id: string, title: string, Page: () => ReactNode): Section {
  return {
    id,
    group: "Layout",
    title,
    fullPage: true,
    Content: function SkeletonDemo() {
      return <Shell current={id}>{Page()}</Shell>;
    },
  };
}

export const layoutSections: Section[] = [
  {
    id: "layout-dashboard",
    group: "Layout",
    title: "Dashboard page",
    fullPage: true,
    Content: DashboardDemo,
  },
  { id: "layout-list", group: "Layout", title: "List page", fullPage: true, Content: ListDemo },
  {
    id: "layout-details",
    group: "Layout",
    title: "Details page",
    fullPage: true,
    Content: DetailsDemo,
  },
  { id: "layout-form", group: "Layout", title: "Form page", fullPage: true, Content: FormDemo },
  {
    id: "layout-settings",
    group: "Layout",
    title: "Settings page",
    fullPage: true,
    Content: SettingsDemo,
  },
  { id: "layout-auth", group: "Layout", title: "Auth page", fullPage: true, Content: AuthDemo },
  skeleton("skeleton-dashboard", "Dashboard skeleton", () => <DashboardPageSkeleton />),
  skeleton("skeleton-list", "List skeleton", () => <ListPageSkeleton />),
  skeleton("skeleton-details", "Details skeleton", () => <DetailsPageSkeleton />),
  skeleton("skeleton-form", "Form skeleton", () => <FormPageSkeleton />),
  skeleton("skeleton-settings", "Settings skeleton", () => <SettingsPageSkeleton />),
  {
    id: "skeleton-auth",
    group: "Layout",
    title: "Auth skeleton",
    fullPage: true,
    // The auth skeleton is its own main landmark, so it is not nested in the admin layout.
    Content: AuthPageSkeleton,
  },
  { id: "states", group: "Layout", title: "Page states", Content: StatesDemo },
  { id: "loaders", group: "Layout", title: "Loaders", Content: LoadersDemo },
];
