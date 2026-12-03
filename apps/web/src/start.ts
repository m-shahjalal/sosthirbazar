import { createSerializationAdapter, isNotFound, isRedirect } from "@tanstack/react-router";
import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";

export const publicErrorMessage = "Something went wrong";

/** Keeps internal error details out of page HTML and server function responses. */
export const safeErrorAdapter = createSerializationAdapter({
  key: "safe-error",
  test: (value): value is Error => value instanceof Error,
  toSerializable: (error) => {
    // The visitor gets a generic error, so the server log is the only place with the cause.
    if (import.meta.env.SSR) console.error(error);
    return null;
  },
  fromSerializable: () => new Error(publicErrorMessage),
});

/** Wraps thrown strings and objects, which the adapter would otherwise not recognize. */
export function toError(thrown: unknown): unknown {
  const known =
    thrown instanceof Error ||
    thrown instanceof Response ||
    isRedirect(thrown) ||
    isNotFound(thrown);
  return known ? thrown : new Error("A non-Error value was thrown", { cause: thrown });
}

const normalizeErrors = createMiddleware({ type: "function" }).server(async ({ next }) => {
  try {
    return await next();
  } catch (thrown) {
    throw toError(thrown);
  }
});

// A custom start file replaces the default CSRF protection, so it is added back here.
const csrf = createCsrfMiddleware({ filter: ({ handlerType }) => handlerType === "serverFn" });

export const startInstance = createStart(() => ({
  serializationAdapters: [safeErrorAdapter],
  requestMiddleware: [csrf],
  functionMiddleware: [normalizeErrors],
}));
