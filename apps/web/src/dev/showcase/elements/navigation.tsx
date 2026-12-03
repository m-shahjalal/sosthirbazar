import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@sosthirbazar/ui/elements/breadcrumb";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@sosthirbazar/ui/elements/navigation-menu";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@sosthirbazar/ui/elements/pagination";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
} from "@sosthirbazar/ui/elements/sidebar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@sosthirbazar/ui/elements/tabs";
import type { Section } from "../types";
import { Block, Glyph, longText, Page } from "./shared";

function Breadcrumbs() {
  return (
    <Block title="Breadcrumb">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="#home">Home</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbEllipsis />
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink href="#catalog">Catalog</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator>/</BreadcrumbSeparator>
          <BreadcrumbItem>
            <BreadcrumbPage>{longText}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </Block>
  );
}

function Paginations() {
  return (
    <Block title="Pagination">
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious href="#page-1" />
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#page-1">1</PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#page-2" isActive>
              2
            </PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationEllipsis />
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#page-9">9</PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationNext href="#page-3" text="Next page" />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </Block>
  );
}

function TabsDemo() {
  return (
    <Block title="Tabs">
      <div className="grid gap-4">
        {(["default", "line"] as const).map((variant) => (
          <Tabs key={variant} defaultValue="one">
            <TabsList variant={variant} aria-label={`Tabs, ${variant}`}>
              <TabsTrigger value="one">One</TabsTrigger>
              <TabsTrigger value="two">Two</TabsTrigger>
              <TabsTrigger value="three" disabled>
                Disabled
              </TabsTrigger>
            </TabsList>
            <TabsContent value="one" className="p-2 text-sm">
              Content of the first {variant} tab.
            </TabsContent>
            <TabsContent value="two" className="p-2 text-sm">
              Content of the second {variant} tab.
            </TabsContent>
          </Tabs>
        ))}
        <Tabs defaultValue="a" orientation="vertical">
          <TabsList aria-label="Vertical tabs">
            <TabsTrigger value="a">Vertical A</TabsTrigger>
            <TabsTrigger value="b">Vertical B</TabsTrigger>
          </TabsList>
          <TabsContent value="a" className="p-2 text-sm">
            Content of vertical A.
          </TabsContent>
          <TabsContent value="b" className="p-2 text-sm">
            Content of vertical B.
          </TabsContent>
        </Tabs>
      </div>
    </Block>
  );
}

function NavigationMenus() {
  return (
    <Block title="Navigation menu">
      <NavigationMenu aria-label="Site sections">
        <NavigationMenuList className="flex-wrap">
          <NavigationMenuItem>
            <NavigationMenuTrigger>Products</NavigationMenuTrigger>
            <NavigationMenuContent>
              <ul className="grid w-56 gap-1 p-1">
                <li>
                  <NavigationMenuLink href="#analytics">Analytics</NavigationMenuLink>
                </li>
                <li>
                  <NavigationMenuLink href="#billing">Billing</NavigationMenuLink>
                </li>
              </ul>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem>
            <NavigationMenuLink href="#docs" className={navigationMenuTriggerStyle()}>
              Docs
            </NavigationMenuLink>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>
    </Block>
  );
}

function Sidebars() {
  return (
    <Block
      title="Sidebar"
      note="The sidebar is fixed to the window when it collapses, so this demo uses the static kind."
    >
      <div className="h-[28rem] max-w-full overflow-hidden rounded-lg border">
        <SidebarProvider cookieName={null} className="h-full min-h-0">
          <Sidebar collapsible="none" className="border-e">
            <SidebarHeader>
              <span className="px-2 font-medium text-sm">Workspace</span>
            </SidebarHeader>
            <SidebarContent>
              <SidebarGroup>
                <SidebarGroupLabel>Pages</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton isActive render={<a href="#side-home" />}>
                        <Glyph name="home" />
                        <span>Home</span>
                      </SidebarMenuButton>
                      <SidebarMenuBadge>12</SidebarMenuBadge>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton variant="outline" render={<a href="#side-inbox" />}>
                        <Glyph name="mail" />
                        <span>Inbox</span>
                      </SidebarMenuButton>
                      <SidebarMenuAction aria-label="More inbox actions">
                        <Glyph name="more" />
                      </SidebarMenuAction>
                      <SidebarMenuSub>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton href="#side-sent">Sent</SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      </SidebarMenuSub>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton disabled>
                        <Glyph name="file" />
                        <span>Disabled</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton size="lg">
                        <Glyph name="star" />
                        <span>{longText}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
              <SidebarSeparator />
              <SidebarGroup>
                <SidebarGroupLabel>Loading</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuSkeleton showIcon />
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </SidebarContent>
            <SidebarFooter>
              <span className="px-2 text-muted-foreground text-xs">Footer</span>
            </SidebarFooter>
          </Sidebar>
          <div className="min-w-0 p-3">
            <SidebarTrigger />
            <p className="text-sm">The area beside the sidebar.</p>
          </div>
        </SidebarProvider>
      </div>
    </Block>
  );
}

function NavigationPage() {
  return (
    <Page>
      <Breadcrumbs />
      <Paginations />
      <TabsDemo />
      <NavigationMenus />
      <Sidebars />
    </Page>
  );
}

export const navigation: Section = {
  id: "elements-navigation",
  group: "Elements",
  title: "Navigation",
  Content: NavigationPage,
};
