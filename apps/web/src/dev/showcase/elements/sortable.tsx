import { Card } from "@bagdad/ui/elements/card";
import { SortableList } from "@bagdad/ui/elements/sortable-list";
import { SortableTree, type TreeAdapter } from "@bagdad/ui/elements/sortable-tree";
import { useState } from "react";
import type { Section } from "../types";
import { Block, Page } from "./shared";

interface Item {
  id: string;
  name: string;
}

interface Node extends Item {
  children: Node[];
}

const adapter: TreeAdapter<Node> = {
  id: (node) => node.id,
  children: (node) => node.children,
  withChildren: (node, children) => ({ ...node, children }),
};

const node = (name: string, ...children: Node[]): Node => ({ id: name.toLowerCase().replace(/\s+/g, "-"), name, children });

function List() {
  const [items, setItems] = useState<Item[]>(["Rice", "Lentils", "Oil", "Salt", "Sugar"].map((name) => ({ id: name, name })));
  return (
    <Block title="Sortable list" note="Drag the handle, or focus it and press Space, the arrows and Space. Alt with Up or Down also moves the item.">
      <div className="max-w-md">
        <SortableList
          items={items}
          getId={(item) => item.id}
          getLabel={(item) => item.name}
          onChange={setItems}
          renderItem={(item, state) => (
            <Card className="flex-row items-center gap-2 p-2">
              {state.handle}
              <span className="font-medium text-sm">{item.name}</span>
            </Card>
          )}
        />
      </div>
    </Block>
  );
}

function Tree() {
  const [items, setItems] = useState<Node[]>([
    node("Vegetables", node("Leafy", node("Spinach"), node("Cabbage")), node("Roots")),
    node("Fish", node("River fish")),
    node("Dairy"),
  ]);
  const [message, setMessage] = useState("");
  return (
    <Block title="Sortable tree" note="Three levels at most. Drag sideways to change the level, or use Alt with the arrow keys on the handle.">
      <div className="max-w-md">
        <SortableTree
          items={items}
          adapter={adapter}
          getLabel={(item) => item.name}
          onChange={(next) => {
            setMessage("");
            setItems(next);
          }}
          onRefuse={(item) => setMessage(`${item.name} cannot go deeper than level 3.`)}
          renderItem={(item, state) => (
            <Card className="flex-row items-center gap-2 p-2">
              {state.handle}
              <span className="font-medium text-sm">{item.name}</span>
            </Card>
          )}
        />
        <p role="status" className="mt-2 min-h-5 text-destructive text-sm">
          {message}
        </p>
      </div>
    </Block>
  );
}

export const sortable: Section = {
  id: "sortable",
  group: "Elements",
  title: "Sortable list and tree",
  Content: () => (
    <Page>
      <List />
      <Tree />
    </Page>
  ),
};
