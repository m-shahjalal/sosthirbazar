import { Button } from "@sosthirbazar/ui/elements/button";
import { ButtonGroup, ButtonGroupSeparator, ButtonGroupText } from "@sosthirbazar/ui/elements/button-group";
import { Spinner } from "@sosthirbazar/ui/elements/spinner";
import { Toggle } from "@sosthirbazar/ui/elements/toggle";
import { ToggleGroup, ToggleGroupItem } from "@sosthirbazar/ui/elements/toggle-group";
import type { Section } from "../types";
import { Block, Glyph, longText, Page, Row } from "./shared";

const variants = ["default", "outline", "secondary", "ghost", "destructive", "link"] as const;
const sizes = ["xs", "sm", "default", "lg"] as const;
const iconSizes = ["icon-xs", "icon-sm", "icon", "icon-lg"] as const;

function Buttons() {
  return (
    <Page>
      <Block title="Button variants and sizes">
        <div className="grid min-w-0 gap-3">
          {sizes.map((size) => (
            <Row key={size}>
              {variants.map((variant) => (
                <Button key={variant} variant={variant} size={size}>
                  {variant} {size}
                </Button>
              ))}
            </Row>
          ))}
        </div>
      </Block>
      <Block title="Button with an icon">
        <Row>
          {variants.map((variant) => (
            <Button key={variant} variant={variant}>
              <span data-icon="inline-start" className="inline-flex">
                <Glyph name="plus" />
              </span>
              Add {variant}
            </Button>
          ))}
          <Button variant="outline">
            Next
            <span data-icon="inline-end" className="inline-flex">
              <Glyph name="check" />
            </span>
          </Button>
        </Row>
      </Block>
      <Block title="Icon only buttons" note="Each one carries an accessible name.">
        <div className="grid gap-3">
          {iconSizes.map((size) => (
            <Row key={size}>
              {variants.map((variant) => (
                <Button
                  key={variant}
                  variant={variant}
                  size={size}
                  aria-label={`${variant} ${size}`}
                >
                  <Glyph name="star" />
                </Button>
              ))}
            </Row>
          ))}
        </div>
      </Block>
      <Block title="Disabled">
        <Row>
          {variants.map((variant) => (
            <Button key={variant} variant={variant} disabled>
              Disabled {variant}
            </Button>
          ))}
        </Row>
      </Block>
      <Block
        title="Busy"
        note="The spinner is hidden from assistive technology; the text says what happens."
      >
        <Row>
          <Button disabled aria-busy="true">
            <Spinner aria-hidden="true" />
            Saving
          </Button>
          <Button variant="outline" disabled aria-busy="true">
            <Spinner aria-hidden="true" />
            Loading
          </Button>
          <Button size="sm" variant="secondary" disabled aria-busy="true">
            <Spinner aria-hidden="true" />
            Working
          </Button>
        </Row>
      </Block>
      <Block title="Long text" note="The label wraps instead of widening the page.">
        <Row>
          <Button className="h-auto max-w-full whitespace-normal py-1.5 text-start">
            {longText}
          </Button>
          <Button
            variant="outline"
            className="h-auto max-w-full whitespace-normal py-1.5 text-start"
          >
            {longText}
          </Button>
        </Row>
      </Block>
      <Block title="Rendered as a link">
        <Row>
          <Button nativeButton={false} render={<a href="#elements-buttons-link" />}>
            Link styled as a button
          </Button>
          <Button variant="link" nativeButton={false} render={<a href="#elements-buttons-link" />}>
            Link variant
          </Button>
        </Row>
      </Block>
    </Page>
  );
}

function Groups() {
  return (
    <Page>
      <Block title="Button group">
        <Row>
          <ButtonGroup aria-label="Text alignment">
            <Button variant="outline">Left</Button>
            <Button variant="outline">Center</Button>
            <Button variant="outline">Right</Button>
          </ButtonGroup>
          <ButtonGroup aria-label="With text and separator">
            <ButtonGroupText>Sort</ButtonGroupText>
            <Button variant="outline">Name</Button>
            <ButtonGroupSeparator />
            <Button variant="outline">Date</Button>
            <Button variant="outline" disabled>
              Size
            </Button>
          </ButtonGroup>
        </Row>
      </Block>
      <Block title="Vertical button group">
        <ButtonGroup orientation="vertical" aria-label="Vertical actions" className="w-fit">
          <Button variant="outline">Top</Button>
          <Button variant="outline">Middle</Button>
          <Button variant="outline">Bottom</Button>
        </ButtonGroup>
      </Block>
      <Block title="Long text in a group">
        <ButtonGroup aria-label="Long labels" className="max-w-full flex-wrap">
          <Button variant="outline" className="h-auto whitespace-normal py-1.5">
            {longText}
          </Button>
          <Button variant="outline">Short</Button>
        </ButtonGroup>
      </Block>
    </Page>
  );
}

function Toggles() {
  return (
    <Page>
      <Block title="Toggle variants and sizes">
        <div className="grid gap-3">
          {(["default", "outline"] as const).map((variant) => (
            <Row key={variant}>
              {(["sm", "default", "lg"] as const).map((size) => (
                <Toggle key={size} variant={variant} size={size}>
                  {variant} {size}
                </Toggle>
              ))}
              <Toggle variant={variant} defaultPressed>
                Pressed {variant}
              </Toggle>
              <Toggle variant={variant} disabled>
                Disabled {variant}
              </Toggle>
              <Toggle variant={variant} aria-label={`Bold ${variant}`}>
                <Glyph name="bold" />
              </Toggle>
            </Row>
          ))}
        </div>
      </Block>
      <Block title="Toggle with long text">
        <Toggle className="h-auto max-w-full whitespace-normal py-1.5 text-start">
          {longText}
        </Toggle>
      </Block>
      <Block title="Toggle group, single choice">
        <Row>
          <ToggleGroup defaultValue={["left"]} aria-label="Alignment, single choice">
            <ToggleGroupItem value="left">Left</ToggleGroupItem>
            <ToggleGroupItem value="center">Center</ToggleGroupItem>
            <ToggleGroupItem value="right">Right</ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup
            variant="outline"
            spacing={0}
            defaultValue={["center"]}
            aria-label="Alignment, joined"
          >
            <ToggleGroupItem value="left">Left</ToggleGroupItem>
            <ToggleGroupItem value="center">Center</ToggleGroupItem>
            <ToggleGroupItem value="right">Right</ToggleGroupItem>
          </ToggleGroup>
        </Row>
      </Block>
      <Block title="Toggle group, multiple choices">
        <Row>
          <ToggleGroup
            multiple
            variant="outline"
            size="sm"
            defaultValue={["bold", "italic"]}
            aria-label="Text style"
          >
            <ToggleGroupItem value="bold" aria-label="Bold">
              <Glyph name="bold" />
            </ToggleGroupItem>
            <ToggleGroupItem value="italic" aria-label="Italic">
              <Glyph name="italic" />
            </ToggleGroupItem>
            <ToggleGroupItem value="underline" aria-label="Underline">
              <Glyph name="underline" />
            </ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup multiple size="lg" aria-label="Large text style">
            <ToggleGroupItem value="bold">Bold</ToggleGroupItem>
            <ToggleGroupItem value="italic">Italic</ToggleGroupItem>
          </ToggleGroup>
        </Row>
      </Block>
      <Block title="Toggle group, vertical and disabled">
        <Row className="items-start">
          <ToggleGroup
            orientation="vertical"
            variant="outline"
            spacing={0}
            defaultValue={["one"]}
            aria-label="Vertical choices"
          >
            <ToggleGroupItem value="one">One</ToggleGroupItem>
            <ToggleGroupItem value="two">Two</ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup disabled defaultValue={["a"]} aria-label="Disabled choices">
            <ToggleGroupItem value="a">Disabled A</ToggleGroupItem>
            <ToggleGroupItem value="b">Disabled B</ToggleGroupItem>
          </ToggleGroup>
        </Row>
      </Block>
    </Page>
  );
}

function ButtonsPage() {
  return (
    <Page>
      <Buttons />
      <Groups />
      <Toggles />
    </Page>
  );
}

export const buttons: Section = {
  id: "elements-buttons",
  group: "Elements",
  title: "Buttons",
  Content: ButtonsPage,
};
