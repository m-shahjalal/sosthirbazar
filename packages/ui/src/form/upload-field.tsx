import { useTranslations } from "@sosthirbazar/i18n";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Button } from "../elements/button";
import { Progress } from "../elements/progress";
import { useFieldContext } from "./context";
import { type FieldProps, FieldShell } from "./field-shell";

export interface UploadedFile {
  key: string;
  name: string;
  size: number;
  status: "uploading" | "done" | "failed";
  /** Given by the adapter once the file is stored. */
  id?: string;
}

export interface UploadAdapter {
  upload: (
    file: File,
    options: { signal: AbortSignal; onProgress: (ratio: number) => void },
  ) => Promise<{ id: string }>;
}

/** Accepts a list of files only when every one of them is stored. */
export function uploadSchema({ min = 0 }: { min?: number } = {}) {
  return z
    .array(z.custom<UploadedFile>())
    .min(min, "required")
    .refine((files) => files.every((file) => file.status === "done"), "uploadPending");
}

let nextKey = 1;

export function UploadField({
  adapter,
  accept,
  maxFiles = 10,
  maxBytes = 10 * 1024 * 1024,
  ...shell
}: FieldProps & { adapter: UploadAdapter; accept?: string; maxFiles?: number; maxBytes?: number }) {
  const field = useFieldContext<UploadedFile[]>();
  const t = useTranslations("form");
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [problem, setProblem] = useState("");
  const running = useRef(new Map<string, AbortController>());
  const sources = useRef(new Map<string, File>());
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controllers = running.current;
    return () => {
      for (const controller of controllers.values()) controller.abort();
    };
  }, []);

  function patch(key: string, change: Partial<UploadedFile>) {
    field.handleChange((files) =>
      files.map((file) => (file.key === key ? { ...file, ...change } : file)),
    );
  }

  async function upload(key: string, file: File) {
    const controller = new AbortController();
    running.current.set(key, controller);
    try {
      const { id } = await adapter.upload(file, {
        signal: controller.signal,
        onProgress: (ratio) => {
          if (!controller.signal.aborted) setProgress((old) => ({ ...old, [key]: ratio }));
        },
      });
      if (controller.signal.aborted) return;
      sources.current.delete(key);
      patch(key, { status: "done", id });
    } catch {
      if (!controller.signal.aborted) patch(key, { status: "failed" });
    } finally {
      running.current.delete(key);
    }
  }

  function add(list: FileList) {
    setProblem("");
    let room = maxFiles - field.state.value.length;
    for (const file of list) {
      if (file.size > maxBytes) {
        setProblem(t("tooLarge", { name: file.name }));
        continue;
      }
      if (room <= 0) {
        setProblem(t("tooMany"));
        break;
      }
      room -= 1;
      const key = `file-${nextKey++}`;
      sources.current.set(key, file);
      field.handleChange((files) => [
        ...files,
        { key, name: file.name, size: file.size, status: "uploading" },
      ]);
      void upload(key, file);
    }
  }

  function remove(key: string) {
    running.current.get(key)?.abort();
    running.current.delete(key);
    sources.current.delete(key);
    field.handleChange((files) => files.filter((file) => file.key !== key));
    picker.current?.focus();
  }

  const status = {
    uploading: (file: UploadedFile) =>
      t("uploading", { name: file.name, percent: progress[file.key] ?? 0 }),
    done: (file: UploadedFile) => t("uploaded", { name: file.name }),
    failed: (file: UploadedFile) => t("uploadFailed", { name: file.name }),
  };

  return (
    <FieldShell {...shell}>
      {({ name: _name, ...control }) => (
        <div className="grid gap-3">
          <input
            {...control}
            ref={picker}
            type="file"
            multiple={maxFiles > 1}
            accept={accept}
            aria-label={undefined}
            className="w-full cursor-pointer rounded-lg border border-input border-dashed p-4 text-sm"
            onChange={(event) => {
              if (event.target.files) add(event.target.files);
              event.target.value = "";
            }}
          />
          {problem ? (
            <p role="alert" className="text-destructive text-sm">
              {problem}
            </p>
          ) : null}
          <ul className="grid gap-2">
            {field.state.value.map((file) => (
              <li key={file.key} className="grid gap-2 rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span role="status" className="min-w-0 break-words text-sm">
                    {status[file.status](file)}
                  </span>
                  <span className="flex gap-2">
                    {file.status === "failed" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const source = sources.current.get(file.key);
                          if (!source) return;
                          patch(file.key, { status: "uploading" });
                          void upload(file.key, source);
                        }}
                      >
                        {t("retryFile", { name: file.name })}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => remove(file.key)}
                    >
                      {t("removeFile", { name: file.name })}
                    </Button>
                  </span>
                </div>
                {file.status === "uploading" ? (
                  <Progress
                    aria-label={file.name}
                    value={Math.round((progress[file.key] ?? 0) * 100)}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </FieldShell>
  );
}
