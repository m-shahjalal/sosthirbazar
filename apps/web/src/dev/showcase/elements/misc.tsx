import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@sosthirbazar/ui/elements/accordion";
import { Button } from "@sosthirbazar/ui/elements/button";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockFooter,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@sosthirbazar/ui/elements/code-block";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@sosthirbazar/ui/elements/collapsible";
import { Kbd, KbdGroup } from "@sosthirbazar/ui/elements/kbd";
import type { Section } from "../types";
import { Block, longText, Page, Row } from "./shared";

const code = `function greet(name) {
  return "Hello, " + name;
}
// ${longText}`;

function Codes() {
  return (
    <Block title="Code block">
      <div className="grid max-w-xl gap-4">
        <CodeBlock>
          <CodeBlockHeader>
            <CodeBlockTitle>greet.js</CodeBlockTitle>
            <CodeBlockActions>
              <CodeBlockCopyButton value={code} />
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent lineNumbers>{code}</CodeBlockContent>
          <CodeBlockFooter>4 lines</CodeBlockFooter>
        </CodeBlock>
        <CodeBlock size="sm">
          <CodeBlockContent wrap>{code}</CodeBlockContent>
        </CodeBlock>
        <CodeBlock variant="destructive">
          <CodeBlockHeader>
            <CodeBlockTitle>Error</CodeBlockTitle>
          </CodeBlockHeader>
          <CodeBlockContent>
            <CodeBlockLine>plain line</CodeBlockLine>
            <CodeBlockLine variant="added">added line</CodeBlockLine>
            <CodeBlockLine variant="removed">removed line</CodeBlockLine>
            <CodeBlockLine variant="highlighted">highlighted line</CodeBlockLine>
            <CodeBlockLine />
          </CodeBlockContent>
        </CodeBlock>
      </div>
    </Block>
  );
}

function Keys() {
  return (
    <Block title="Keyboard keys">
      <Row>
        <Kbd>Esc</Kbd>
        <KbdGroup>
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
        <Kbd className="max-w-full">{longText}</Kbd>
      </Row>
    </Block>
  );
}

function Accordions() {
  return (
    <Block title="Accordion">
      <div className="grid max-w-xl gap-4">
        <Accordion defaultValue={["one"]}>
          <AccordionItem value="one">
            <AccordionTrigger>Open at first</AccordionTrigger>
            <AccordionContent>Content of the first item.</AccordionContent>
          </AccordionItem>
          <AccordionItem value="two">
            <AccordionTrigger>Closed at first</AccordionTrigger>
            <AccordionContent>Content of the second item.</AccordionContent>
          </AccordionItem>
          <AccordionItem value="three" disabled>
            <AccordionTrigger>Disabled</AccordionTrigger>
            <AccordionContent>Never shown.</AccordionContent>
          </AccordionItem>
          <AccordionItem value="four">
            <AccordionTrigger>{longText}</AccordionTrigger>
            <AccordionContent>{longText}</AccordionContent>
          </AccordionItem>
        </Accordion>
        <Accordion multiple defaultValue={["a", "b"]}>
          <AccordionItem value="a">
            <AccordionTrigger>Several open, first</AccordionTrigger>
            <AccordionContent>Content a.</AccordionContent>
          </AccordionItem>
          <AccordionItem value="b">
            <AccordionTrigger>Several open, second</AccordionTrigger>
            <AccordionContent>Content b.</AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </Block>
  );
}

function Collapsibles() {
  return (
    <Block title="Collapsible">
      <Row className="items-start">
        <Collapsible className="grid gap-2">
          <CollapsibleTrigger render={<Button variant="outline" size="sm" />}>
            Show details
          </CollapsibleTrigger>
          <CollapsibleContent className="text-sm">Hidden details.</CollapsibleContent>
        </Collapsible>
        <Collapsible defaultOpen className="grid gap-2">
          <CollapsibleTrigger render={<Button variant="outline" size="sm" />}>
            Open at first
          </CollapsibleTrigger>
          <CollapsibleContent className="text-sm">Visible details.</CollapsibleContent>
        </Collapsible>
        <Collapsible disabled className="grid gap-2">
          <CollapsibleTrigger render={<Button variant="outline" size="sm" disabled />}>
            Disabled
          </CollapsibleTrigger>
          <CollapsibleContent>Never shown.</CollapsibleContent>
        </Collapsible>
      </Row>
    </Block>
  );
}

function MiscPage() {
  return (
    <Page>
      <Codes />
      <Keys />
      <Accordions />
      <Collapsibles />
    </Page>
  );
}

export const misc: Section = {
  id: "elements-misc",
  group: "Elements",
  title: "Misc",
  Content: MiscPage,
};
