import { Button } from "@sosthirbazar/ui/elements/button";
import { DatePicker } from "@sosthirbazar/ui/elements/date-picker";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
} from "@sosthirbazar/ui/elements/field";
import { Input } from "@sosthirbazar/ui/elements/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@sosthirbazar/ui/elements/input-group";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@sosthirbazar/ui/elements/input-otp";
import { Label } from "@sosthirbazar/ui/elements/label";
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@sosthirbazar/ui/elements/native-select";
import { Slider } from "@sosthirbazar/ui/elements/slider";
import { Textarea } from "@sosthirbazar/ui/elements/textarea";
import { TimePicker } from "@sosthirbazar/ui/elements/time-picker";
import { useId, useState } from "react";
import type { Section } from "../types";
import { Block, Glyph, Grid, longText, Page } from "./shared";

function TextInputs() {
  const id = useId();
  const types = ["text", "email", "password", "number", "search", "tel", "url"] as const;
  return (
    <Block title="Input">
      <Grid>
        {types.map((type) => (
          <Input
            key={type}
            type={type}
            aria-label={`${type} input`}
            placeholder={`Type ${type}`}
            autoComplete="off"
          />
        ))}
        <Input type="file" aria-label="file input" />
        <Input aria-label="Disabled input" disabled defaultValue="Disabled" />
        <Input aria-label="Read only input" readOnly defaultValue="Read only" />
        <div className="grid gap-1">
          <Input
            aria-label="Invalid input"
            aria-invalid="true"
            aria-describedby={`${id}-error`}
            defaultValue="not an email"
          />
          <p id={`${id}-error`} className="text-destructive text-sm">
            Enter a valid email.
          </p>
        </div>
        <Input aria-label="Long value" defaultValue={longText} />
        <Input aria-label="Placeholder only" placeholder={longText} />
      </Grid>
    </Block>
  );
}

function Areas() {
  const id = useId();
  return (
    <Block title="Textarea and label">
      <Grid>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-a`}>Notes</Label>
          <Textarea id={`${id}-a`} placeholder="Write a note" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-b`}>Disabled notes</Label>
          <Textarea id={`${id}-b`} disabled defaultValue="Disabled" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-c`}>Invalid notes</Label>
          <Textarea
            id={`${id}-c`}
            aria-invalid="true"
            aria-describedby={`${id}-c-error`}
            defaultValue="Too short"
          />
          <p id={`${id}-c-error`} className="text-destructive text-sm">
            Write at least 20 characters.
          </p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-d`}>Long notes</Label>
          <Textarea id={`${id}-d`} defaultValue={`${longText}. ${longText}.`} />
        </div>
      </Grid>
    </Block>
  );
}

function Groups() {
  return (
    <Block title="Input group">
      <Grid>
        <InputGroup>
          <InputGroupAddon>
            <Glyph name="search" />
          </InputGroupAddon>
          <InputGroupInput aria-label="Search the catalog" placeholder="Search" />
        </InputGroup>
        <InputGroup>
          <InputGroupAddon>
            <InputGroupText>https://</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput aria-label="Website address" placeholder="example.com" />
          <InputGroupAddon align="inline-end">
            <InputGroupButton aria-label="Copy the address">
              <Glyph name="file" />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <InputGroup data-disabled="true">
          <InputGroupAddon>
            <InputGroupText>Disabled</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput aria-label="Disabled grouped input" disabled defaultValue="Disabled" />
        </InputGroup>
        <InputGroup>
          <InputGroupInput
            aria-label="Invalid grouped input"
            aria-invalid="true"
            defaultValue="Wrong"
          />
          <InputGroupAddon align="inline-end">
            <InputGroupText>Invalid</InputGroupText>
          </InputGroupAddon>
        </InputGroup>
        <InputGroup>
          <InputGroupTextarea aria-label="Message with a toolbar" placeholder="Write a message" />
          <InputGroupAddon align="block-end">
            <InputGroupText>0 / 200</InputGroupText>
            <InputGroupButton variant="default" size="sm" className="ms-auto">
              Send
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <InputGroup>
          <InputGroupAddon align="block-start">
            <InputGroupText>{longText}</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput aria-label="Input under a long caption" />
        </InputGroup>
      </Grid>
    </Block>
  );
}

function OneTimeCodes() {
  const [value, setValue] = useState("12");
  const [invalid, setInvalid] = useState("123456");
  return (
    <Block title="One time code">
      <Grid>
        <InputOTP maxLength={6} value={value} onChange={setValue} aria-label="Verification code">
          <InputOTPGroup>
            <InputOTPSlot index={0} />
            <InputOTPSlot index={1} />
            <InputOTPSlot index={2} />
          </InputOTPGroup>
          <InputOTPSeparator />
          <InputOTPGroup>
            <InputOTPSlot index={3} />
            <InputOTPSlot index={4} />
            <InputOTPSlot index={5} />
          </InputOTPGroup>
        </InputOTP>
        <InputOTP maxLength={4} disabled aria-label="Disabled code" value="12" onChange={() => {}}>
          <InputOTPGroup>
            <InputOTPSlot index={0} />
            <InputOTPSlot index={1} />
            <InputOTPSlot index={2} />
            <InputOTPSlot index={3} />
          </InputOTPGroup>
        </InputOTP>
        <InputOTP
          maxLength={6}
          value={invalid}
          onChange={setInvalid}
          aria-label="Invalid code"
          aria-invalid="true"
        >
          <InputOTPGroup>
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <InputOTPSlot key={index} index={index} />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </Grid>
    </Block>
  );
}

function Selects() {
  const id = useId();
  return (
    <Block title="Native select">
      <Grid>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-a`}>Country</Label>
          <NativeSelect id={`${id}-a`} defaultValue="bd" className="w-full">
            <NativeSelectOption value="bd">Bangladesh</NativeSelectOption>
            <NativeSelectOption value="in">India</NativeSelectOption>
            <NativeSelectOptGroup label="Other">
              <NativeSelectOption value="np">Nepal</NativeSelectOption>
              <NativeSelectOption value="lk" disabled>
                Sri Lanka (unavailable)
              </NativeSelectOption>
            </NativeSelectOptGroup>
          </NativeSelect>
        </div>
        <NativeSelect aria-label="Small select" size="sm" className="w-full">
          <NativeSelectOption value="1">Small</NativeSelectOption>
        </NativeSelect>
        <NativeSelect aria-label="Disabled select" disabled className="w-full">
          <NativeSelectOption value="1">Disabled</NativeSelectOption>
        </NativeSelect>
        <NativeSelect aria-label="Invalid select" aria-invalid="true" className="w-full">
          <NativeSelectOption value="1">Invalid</NativeSelectOption>
        </NativeSelect>
        <NativeSelect aria-label="Select with a long option" className="w-full">
          <NativeSelectOption value="1">{longText}</NativeSelectOption>
        </NativeSelect>
      </Grid>
    </Block>
  );
}

function Sliders() {
  const single = useId();
  const range = useId();
  const off = useId();
  return (
    <Block title="Slider" note="A single slider takes its name from aria-labelledby on the root.">
      <Grid>
        <div className="grid gap-2">
          <span id={single} className="font-medium text-sm">
            Volume
          </span>
          <Slider aria-labelledby={single} defaultValue={[40]} />
        </div>
        <div className="grid gap-2">
          <span id={range} className="font-medium text-sm">
            Price range
          </span>
          <Slider aria-labelledby={range} defaultValue={[20, 70]} />
        </div>
        <div className="grid gap-2">
          <span id={off} className="font-medium text-sm">
            Disabled
          </span>
          <Slider aria-labelledby={off} defaultValue={[60]} disabled />
        </div>
        <VerticalSlider />
      </Grid>
    </Block>
  );
}

function VerticalSlider() {
  const id = useId();
  return (
    <div className="grid h-40 gap-2">
      <span id={id} className="font-medium text-sm">
        Vertical
      </span>
      <Slider aria-labelledby={id} defaultValue={[30]} orientation="vertical" />
    </div>
  );
}

function Fields() {
  const id = useId();
  return (
    <Block title="Field">
      <FieldGroup className="max-w-xl">
        <Field>
          <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
          <Input id={`${id}-name`} autoComplete="off" />
          <FieldDescription>As on the passport.</FieldDescription>
        </Field>
        <Field data-invalid="true">
          <FieldLabel htmlFor={`${id}-email`}>Email</FieldLabel>
          <Input
            id={`${id}-email`}
            aria-invalid="true"
            aria-describedby={`${id}-email-error`}
            defaultValue="nobody"
            autoComplete="off"
          />
          <FieldError id={`${id}-email-error`}>Enter a valid email.</FieldError>
        </Field>
        <Field data-invalid="true">
          <FieldLabel htmlFor={`${id}-many`}>Several errors</FieldLabel>
          <Input id={`${id}-many`} aria-invalid="true" autoComplete="off" />
          <FieldError errors={[{ message: "Required" }, { message: "At least 3 characters" }]} />
        </Field>
        <Field data-disabled="true">
          <FieldLabel htmlFor={`${id}-off`}>Disabled</FieldLabel>
          <Input id={`${id}-off`} disabled defaultValue="Disabled" />
        </Field>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor={`${id}-h`}>Horizontal</FieldLabel>
            <FieldDescription>The label sits beside the control.</FieldDescription>
          </FieldContent>
          <Input id={`${id}-h`} className="max-w-40" autoComplete="off" />
        </Field>
        <Field orientation="responsive">
          <FieldContent>
            <FieldLabel htmlFor={`${id}-r`}>Responsive</FieldLabel>
            <FieldDescription>Stacks on narrow containers.</FieldDescription>
          </FieldContent>
          <Input id={`${id}-r`} className="max-w-40" autoComplete="off" />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-long`}>{longText}</FieldLabel>
          <Input id={`${id}-long`} autoComplete="off" />
          <FieldDescription>{longText}</FieldDescription>
        </Field>
        <FieldSeparator>Or</FieldSeparator>
        <FieldSeparator />
        <FieldSet>
          <FieldLegend>Contact</FieldLegend>
          <FieldDescription>How we reach you.</FieldDescription>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${id}-phone`}>Phone</FieldLabel>
              <Input id={`${id}-phone`} type="tel" autoComplete="off" />
            </Field>
            <Field>
              <FieldTitle>Title instead of a label</FieldTitle>
              <FieldDescription>For content that is not a control name.</FieldDescription>
            </Field>
          </FieldGroup>
        </FieldSet>
        <FieldSet>
          <FieldLegend variant="label">Legend styled as a label</FieldLegend>
          <Button variant="outline" className="w-fit">
            Action
          </Button>
        </FieldSet>
      </FieldGroup>
    </Block>
  );
}

function Dates() {
  const [day, setDay] = useState<Date | undefined>(new Date(2026, 0, 15));
  const [empty, setEmpty] = useState<Date | undefined>(undefined);
  const [time, setTime] = useState<string | null>("14:30");
  return (
    <Block title="Date and time pickers">
      <Grid>
        <DatePicker aria-label="Chosen date" value={day} onChange={setDay} />
        <DatePicker
          aria-label="Date in January 2026"
          value={empty}
          onChange={setEmpty}
          min={new Date(2026, 0, 5)}
          max={new Date(2026, 0, 25)}
        />
        <DatePicker aria-label="Disabled date" value={day} onChange={setDay} disabled />
        <TimePicker aria-label="Meeting time" value={time} onChange={setTime} />
        <TimePicker
          aria-label="Time in 15 minute steps"
          value={null}
          onChange={setTime}
          step={15}
        />
      </Grid>
    </Block>
  );
}

function InputsPage() {
  return (
    <Page>
      <TextInputs />
      <Dates />
      <Areas />
      <Groups />
      <OneTimeCodes />
      <Selects />
      <Sliders />
      <Fields />
    </Page>
  );
}

export const inputs: Section = {
  id: "elements-inputs",
  group: "Elements",
  title: "Inputs",
  Content: InputsPage,
};
