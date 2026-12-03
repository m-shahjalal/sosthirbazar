import { Checkbox } from "@sosthirbazar/ui/elements/checkbox";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
  ComboboxValue,
  useComboboxAnchor,
} from "@sosthirbazar/ui/elements/combobox";
import { Label } from "@sosthirbazar/ui/elements/label";
import { RadioGroup, RadioGroupItem } from "@sosthirbazar/ui/elements/radio-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@sosthirbazar/ui/elements/select";
import { Switch } from "@sosthirbazar/ui/elements/switch";
import { type ReactNode, useId } from "react";
import type { Section } from "../types";
import { Block, Grid, longText, Page, Row } from "./shared";

/** A control named by the text beside it, which also toggles it when clicked. */
function Labeled({ label, control }: { label: string; control: (labelId: string) => ReactNode }) {
  const id = useId();
  return (
    <Label className="min-w-0 items-start gap-2 leading-snug">
      {control(id)}
      <span id={id}>{label}</span>
    </Label>
  );
}

function Checkboxes() {
  return (
    <Block title="Checkbox">
      <Grid>
        <Labeled label="Unchecked" control={(id) => <Checkbox aria-labelledby={id} />} />
        <Labeled
          label="Checked"
          control={(id) => <Checkbox aria-labelledby={id} defaultChecked />}
        />
        <Labeled
          label="Indeterminate"
          control={(id) => <Checkbox aria-labelledby={id} indeterminate />}
        />
        <Labeled label="Disabled" control={(id) => <Checkbox aria-labelledby={id} disabled />} />
        <Labeled
          label="Disabled and checked"
          control={(id) => <Checkbox aria-labelledby={id} disabled defaultChecked />}
        />
        <Labeled
          label="Invalid"
          control={(id) => <Checkbox aria-labelledby={id} aria-invalid="true" />}
        />
        <Labeled label={longText} control={(id) => <Checkbox aria-labelledby={id} />} />
      </Grid>
    </Block>
  );
}

function Radios() {
  const names = useId();
  return (
    <Block title="Radio group">
      <Grid>
        <RadioGroup defaultValue="b" aria-label="Plan">
          {["a", "b", "c"].map((value) => (
            <Labeled
              key={value}
              label={`Plan ${value.toUpperCase()}`}
              control={(id) => <RadioGroupItem value={value} aria-labelledby={id} />}
            />
          ))}
        </RadioGroup>
        <RadioGroup defaultValue="x" disabled aria-label="Disabled plan">
          {["x", "y"].map((value) => (
            <Labeled
              key={value}
              label={`Disabled ${value}`}
              control={(id) => <RadioGroupItem value={value} aria-labelledby={id} />}
            />
          ))}
        </RadioGroup>
        <RadioGroup aria-label="Plan with one disabled item" name={`${names}-one`}>
          <Labeled
            label="Available"
            control={(id) => <RadioGroupItem value="1" aria-labelledby={id} />}
          />
          <Labeled
            label="Unavailable"
            control={(id) => <RadioGroupItem value="2" disabled aria-labelledby={id} />}
          />
        </RadioGroup>
        <RadioGroup aria-label="Invalid plan" aria-invalid="true">
          <Labeled
            label="Invalid item"
            control={(id) => <RadioGroupItem value="1" aria-invalid="true" aria-labelledby={id} />}
          />
        </RadioGroup>
        <RadioGroup aria-label="Long labels">
          <Labeled
            label={longText}
            control={(id) => <RadioGroupItem value="long" aria-labelledby={id} />}
          />
        </RadioGroup>
      </Grid>
    </Block>
  );
}

function Switches() {
  return (
    <Block title="Switch">
      <Grid>
        <Labeled label="Off" control={(id) => <Switch aria-labelledby={id} />} />
        <Labeled label="On" control={(id) => <Switch aria-labelledby={id} defaultChecked />} />
        <Labeled label="Small" control={(id) => <Switch aria-labelledby={id} size="sm" />} />
        <Labeled
          label="Small and on"
          control={(id) => <Switch aria-labelledby={id} size="sm" defaultChecked />}
        />
        <Labeled label="Disabled" control={(id) => <Switch aria-labelledby={id} disabled />} />
        <Labeled
          label="Disabled and on"
          control={(id) => <Switch aria-labelledby={id} disabled defaultChecked />}
        />
        <Labeled
          label="Invalid"
          control={(id) => <Switch aria-labelledby={id} aria-invalid="true" />}
        />
        <Labeled label={longText} control={(id) => <Switch aria-labelledby={id} />} />
      </Grid>
    </Block>
  );
}

const fruitItems = [
  { value: "apple", label: "Apple" },
  { value: "banana", label: "Banana" },
  { value: "cherry", label: "Cherry" },
  { value: "long", label: longText },
];

function Selects() {
  return (
    <Block title="Select">
      <Grid>
        <Select items={fruitItems} defaultValue="banana">
          <SelectTrigger aria-label="Fruit" className="w-full">
            <SelectValue placeholder="Pick a fruit" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel>Fruit</SelectLabel>
              <SelectItem value="apple">Apple</SelectItem>
              <SelectItem value="banana">Banana</SelectItem>
              <SelectItem value="cherry" disabled>
                Cherry (sold out)
              </SelectItem>
            </SelectGroup>
            <SelectSeparator />
            <SelectGroup>
              <SelectLabel>Other</SelectLabel>
              <SelectItem value="long">{longText}</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <Select items={fruitItems}>
          <SelectTrigger aria-label="Fruit with a placeholder" size="sm" className="w-full">
            <SelectValue placeholder="Small, nothing chosen" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="apple">Apple</SelectItem>
          </SelectContent>
        </Select>
        <Select items={fruitItems} defaultValue="apple" disabled>
          <SelectTrigger aria-label="Disabled fruit" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="apple">Apple</SelectItem>
          </SelectContent>
        </Select>
        <Select items={fruitItems}>
          <SelectTrigger aria-label="Invalid fruit" aria-invalid="true" className="w-full">
            <SelectValue placeholder="Invalid" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="apple">Apple</SelectItem>
          </SelectContent>
        </Select>
        <Select items={fruitItems} defaultValue="long">
          <SelectTrigger aria-label="Fruit with a long value" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="long">{longText}</SelectItem>
          </SelectContent>
        </Select>
      </Grid>
    </Block>
  );
}

const fruits = ["Apple", "Banana", "Cherry", "Grape", longText];
const groups = [
  { value: "Fruit", items: ["Apple", "Banana"] },
  { value: "Berries", items: ["Cherry", "Grape"] },
];

function Single({ label, ...props }: { label: string; disabled?: boolean; invalid?: boolean }) {
  return (
    <Combobox items={fruits} {...(props.disabled ? { disabled: true } : {})}>
      <ComboboxInput
        aria-label={label}
        placeholder="Search fruit"
        showClear
        {...(props.invalid ? { "aria-invalid": true } : {})}
      />
      <ComboboxContent>
        <ComboboxEmpty>No fruit found.</ComboboxEmpty>
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem key={item} value={item}>
              {item}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

function Grouped() {
  return (
    <Combobox items={groups}>
      <ComboboxInput aria-label="Grouped fruit" placeholder="Search grouped fruit" />
      <ComboboxContent>
        <ComboboxEmpty>No fruit found.</ComboboxEmpty>
        <ComboboxList>
          {(group: { value: string; items: string[] }) => (
            <ComboboxGroup key={group.value} items={group.items}>
              <ComboboxLabel>{group.value}</ComboboxLabel>
              <ComboboxCollection>
                {(item: string) => (
                  <ComboboxItem key={item} value={item}>
                    {item}
                  </ComboboxItem>
                )}
              </ComboboxCollection>
              <ComboboxSeparator />
            </ComboboxGroup>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

function Multiple() {
  const anchor = useComboboxAnchor();
  return (
    <Combobox items={fruits} multiple defaultValue={["Apple", "Banana"]}>
      <ComboboxChips ref={anchor}>
        <ComboboxValue>
          {(values: string[]) => (
            <>
              {values.map((value) => (
                <ComboboxChip key={value}>{value}</ComboboxChip>
              ))}
              <ComboboxChipsInput aria-label="Add a fruit" />
            </>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>No fruit found.</ComboboxEmpty>
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem key={item} value={item}>
              {item}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

function Comboboxes() {
  return (
    <Block title="Combobox" note="The lists open on interaction. The chips of the last one wrap.">
      <Grid>
        <Single label="Fruit search" />
        <Single label="Disabled fruit search" disabled />
        <Single label="Invalid fruit search" invalid />
        <Grouped />
      </Grid>
      <Row className="items-start">
        <div className="min-w-0 max-w-full flex-1">
          <Multiple />
        </div>
      </Row>
    </Block>
  );
}

function ChoicesPage() {
  return (
    <Page>
      <Checkboxes />
      <Radios />
      <Switches />
      <Selects />
      <Comboboxes />
    </Page>
  );
}

export const choices: Section = {
  id: "elements-choices",
  group: "Elements",
  title: "Choices",
  Content: ChoicesPage,
};
