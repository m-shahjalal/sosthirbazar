import {
  type Option,
  type UploadAdapter,
  type UploadedFile,
  uploadSchema,
  useAppForm,
} from "@sosthirbazar/ui/form";
import { toast } from "@sosthirbazar/ui/overlays";
import { z } from "zod";
import type { Section } from "./types";

const people: Option[] = ["Ada", "Alan", "Grace", "Katherine", "Linus"].map((label) => ({
  value: label.toLowerCase(),
  label,
}));
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function loadPeople(search: string, signal: AbortSignal) {
  await wait(150);
  signal.throwIfAborted();
  return people.filter(({ label }) => label.toLowerCase().includes(search.toLowerCase()));
}

const uploads: UploadAdapter = {
  async upload(file, { signal, onProgress }) {
    for (const ratio of [0.25, 0.5, 0.75]) {
      await wait(100);
      signal.throwIfAborted();
      onProgress(ratio);
    }
    return { id: file.name };
  },
};

const schema = z.object({
  name: z.string().min(1, "required"),
  email: z.email("email"),
  age: z.number("number").nullable(),
  about: z.string(),
  role: z
    .string("required")
    .nullable()
    .refine((value) => value !== null, "required"),
  manager: z.string().nullable(),
  plan: z.string().nullable(),
  company: z.boolean(),
  companyName: z.string(),
  news: z.boolean(),
  start: z.string().nullable(),
  country: z.string().nullable(),
  contacts: z.array(z.object({ phone: z.string().min(1, "required") })),
  files: uploadSchema(),
});

function AllFields() {
  const form = useAppForm({
    defaultValues: {
      name: "",
      email: "",
      age: null as number | null,
      about: "",
      role: null as string | null,
      manager: null as string | null,
      plan: "basic" as string | null,
      company: false,
      companyName: "",
      news: false,
      start: null as string | null,
      country: null as string | null,
      contacts: [{ phone: "" }],
      files: [] as UploadedFile[],
    },
    validators: { onSubmit: schema },
    onSubmit: async () => {
      await wait(300);
      toast.success("Saved");
    },
  });
  return (
    <form.AppForm>
      <form.Root className="grid max-w-2xl gap-6">
        <form.AppField name="name">
          {(field) => <field.TextField label="Name" description="As on the passport" />}
        </form.AppField>
        <form.AppField name="email">
          {(field) => <field.TextField label="Email" type="email" autoComplete="email" />}
        </form.AppField>
        <form.AppField name="age">
          {(field) => <field.NumberField label="Age" optional />}
        </form.AppField>
        <form.AppField name="about">
          {(field) => <field.TextareaField label="About" optional />}
        </form.AppField>
        <form.AppField name="role">
          {(field) => (
            <field.SelectField
              label="Role"
              options={[
                { value: "admin", label: "Admin" },
                { value: "viewer", label: "Viewer" },
              ]}
            />
          )}
        </form.AppField>
        <form.AppField name="manager">
          {(field) => <field.AsyncSelectField label="Manager" optional loadOptions={loadPeople} />}
        </form.AppField>
        <form.AppField name="country">
          {(field) => (
            <field.SearchSelectField
              label="Country"
              optional
              options={["Bangladesh", "India", "Japan", "Nepal", "Sri Lanka"].map((label) => ({
                value: label.toLowerCase().replace(" ", "-"),
                label,
              }))}
            />
          )}
        </form.AppField>
        <form.AppField name="plan">
          {(field) => (
            <field.RadioField
              label="Plan"
              options={[
                { value: "basic", label: "Basic" },
                { value: "pro", label: "Pro" },
              ]}
            />
          )}
        </form.AppField>
        <form.AppField name="company">
          {(field) => <field.CheckboxField label="For a company" />}
        </form.AppField>
        <form.Subscribe selector={(state) => state.values.company}>
          {(company) =>
            company ? (
              <form.AppField name="companyName">
                {(field) => <field.TextField label="Company name" />}
              </form.AppField>
            ) : null
          }
        </form.Subscribe>
        <form.AppField name="news">
          {(field) => <field.SwitchField label="Send news" />}
        </form.AppField>
        <form.AppField name="start">
          {(field) => (
            <field.DateField label="Start date" optional min="2026-01-01" max="2027-12-31" />
          )}
        </form.AppField>
        <form.AppField name="contacts" mode="array">
          {(list) => (
            <list.ArrayField label="Contacts" newItem={() => ({ phone: "" })}>
              {(index) => (
                <form.AppField name={`contacts[${index}].phone`}>
                  {(field) => <field.TextField label={`Phone ${index + 1}`} type="tel" />}
                </form.AppField>
              )}
            </list.ArrayField>
          )}
        </form.AppField>
        <form.AppField name="files">
          {(field) => <field.UploadField label="Files" optional adapter={uploads} />}
        </form.AppField>
        <div className="flex gap-2">
          <form.SubmitButton />
          <form.ResetButton />
        </div>
      </form.Root>
    </form.AppForm>
  );
}

const required = { onSubmit: z.string().min(1, "required") };

function Steps() {
  const form = useAppForm({
    defaultValues: { name: "", city: "" },
    onSubmit: () => {
      toast.success("Saved");
    },
  });
  return (
    <form.AppForm>
      <form.Root className="max-w-2xl">
        <form.Wizard
          steps={[
            {
              id: "person",
              title: "Person",
              fields: ["name"],
              content: (
                <form.AppField name="name" validators={required}>
                  {(field) => <field.TextField label="Name" />}
                </form.AppField>
              ),
            },
            {
              id: "place",
              title: "Place",
              fields: ["city"],
              content: (
                <form.AppField name="city" validators={required}>
                  {(field) => <field.TextField label="City" />}
                </form.AppField>
              ),
            },
          ]}
        />
      </form.Root>
    </form.AppForm>
  );
}

export const formSections: Section[] = [
  { id: "form", group: "Forms", title: "Form", Content: AllFields },
  { id: "wizard", group: "Forms", title: "Form in steps", Content: Steps },
];
