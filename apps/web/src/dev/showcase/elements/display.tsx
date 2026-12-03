import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "@sosthirbazar/ui/elements/avatar";
import { Badge } from "@sosthirbazar/ui/elements/badge";
import { Button } from "@sosthirbazar/ui/elements/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@sosthirbazar/ui/elements/card";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@sosthirbazar/ui/elements/item";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@sosthirbazar/ui/elements/table";
import type { Section } from "../types";
import { Block, Glyph, longText, Page, pictureUrl, Row } from "./shared";

const badgeVariants = ["default", "secondary", "destructive", "outline", "ghost", "link"] as const;

function Avatars() {
  return (
    <Block title="Avatar">
      <Row>
        {(["sm", "default", "lg"] as const).map((size) => (
          <Avatar key={size} size={size}>
            <AvatarImage src={pictureUrl} alt={`Picture, ${size}`} />
            <AvatarFallback>AL</AvatarFallback>
          </Avatar>
        ))}
        <Avatar>
          <AvatarFallback>GH</AvatarFallback>
        </Avatar>
        <Avatar>
          <AvatarFallback>{longText.slice(0, 2)}</AvatarFallback>
          <AvatarBadge>
            <span className="sr-only">Online</span>
          </AvatarBadge>
        </Avatar>
        <AvatarGroup>
          <Avatar>
            <AvatarFallback>AL</AvatarFallback>
          </Avatar>
          <Avatar>
            <AvatarFallback>AT</AvatarFallback>
          </Avatar>
          <AvatarGroupCount>+3</AvatarGroupCount>
        </AvatarGroup>
      </Row>
    </Block>
  );
}

function Badges() {
  return (
    <Block title="Badge">
      <Row>
        {badgeVariants.map((variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ))}
        <Badge>
          <span data-icon="inline-start" className="inline-flex">
            <Glyph name="check" />
          </span>
          With icon
        </Badge>
        <Badge variant="outline" render={<a href="#elements-badge-link" />}>
          As a link
        </Badge>
      </Row>
      <Row>
        <Badge className="h-auto max-w-full whitespace-normal">{longText}</Badge>
      </Row>
    </Block>
  );
}

function Cards() {
  return (
    <Block title="Card">
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Default card</CardTitle>
            <CardDescription>A description under the title.</CardDescription>
            <CardAction>
              <Button size="xs" variant="outline">
                Edit
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>Content of the card.</CardContent>
          <CardFooter>
            <Button size="sm">Save</Button>
          </CardFooter>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Small card</CardTitle>
            <CardDescription>Tighter spacing.</CardDescription>
          </CardHeader>
          <CardContent>Content of the card.</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{longText}</CardTitle>
            <CardDescription>{longText}</CardDescription>
          </CardHeader>
          <CardContent className="break-words">{longText}</CardContent>
        </Card>
      </div>
    </Block>
  );
}

const rows = [
  { id: "INV-1", name: "Ada Lovelace", status: "Paid", total: "$250.00" },
  { id: "INV-2", name: "Alan Turing", status: "Pending", total: "$150.00" },
  { id: "INV-3", name: longText, status: "Overdue", total: "$350.00" },
];

function Tables() {
  return (
    <Block
      title="Table"
      note="The table scrolls inside its own box; each row has a link so the box can be reached with the keyboard."
    >
      <Table>
        <TableCaption>Recent invoices</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Invoice</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-end">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <a href={`#${row.id}`} className="underline">
                  {row.id}
                </a>
              </TableCell>
              <TableCell>{row.name}</TableCell>
              <TableCell>{row.status}</TableCell>
              <TableCell className="text-end">{row.total}</TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={3}>Total</TableCell>
            <TableCell className="text-end">$750.00</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </Block>
  );
}

function Items() {
  return (
    <Block title="Item">
      <div className="grid max-w-2xl gap-4">
        {(["default", "outline", "muted"] as const).map((variant) => (
          <Item key={variant} variant={variant}>
            <ItemMedia variant="icon">
              <Glyph name="mail" />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{variant} item</ItemTitle>
              <ItemDescription>Description of the {variant} item.</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button size="sm" variant="outline">
                Open {variant}
              </Button>
            </ItemActions>
          </Item>
        ))}
        {(["sm", "xs"] as const).map((size) => (
          <Item key={size} variant="outline" size={size}>
            <ItemMedia variant="image">
              <img src={pictureUrl} alt="" width={40} height={40} />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Size {size}</ItemTitle>
            </ItemContent>
          </Item>
        ))}
        <Item variant="outline">
          <ItemHeader>
            <ItemTitle>With a header and a footer</ItemTitle>
          </ItemHeader>
          <ItemContent>
            <ItemDescription>{longText}</ItemDescription>
          </ItemContent>
          <ItemFooter>
            <span className="text-muted-foreground text-sm">Footer text</span>
          </ItemFooter>
        </Item>
        <Item variant="outline" render={<a href="#elements-item-link" />}>
          <ItemContent>
            <ItemTitle>Rendered as a link</ItemTitle>
            <ItemDescription>The whole item is the link.</ItemDescription>
          </ItemContent>
        </Item>
        <ItemGroup>
          <Item>
            <ItemContent>
              <ItemTitle>First in a group</ItemTitle>
            </ItemContent>
          </Item>
          <ItemSeparator />
          <Item>
            <ItemContent>
              <ItemTitle>Second in a group</ItemTitle>
            </ItemContent>
          </Item>
        </ItemGroup>
      </div>
    </Block>
  );
}

function DisplayPage() {
  return (
    <Page>
      <Avatars />
      <Badges />
      <Cards />
      <Tables />
      <Items />
    </Page>
  );
}

export const display: Section = {
  id: "elements-display",
  group: "Elements",
  title: "Display",
  Content: DisplayPage,
};
