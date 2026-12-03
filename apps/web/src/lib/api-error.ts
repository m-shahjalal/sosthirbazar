import { useTranslations } from "@sosthirbazar/i18n"

import { ApiError } from "./api"

/**
 * The message to show for a failed request: a translated text for a known error code (the API sends the
 * code, not a sentence for the screen), the server's own message for any other API error, else a generic one.
 */
export function useApiErrorText() {
  const codes = useTranslations("admin.apiErrors")
  const common = useTranslations("admin.common")
  return (error: unknown): string => {
    if (!(error instanceof ApiError)) return common("saveFailed")
    if (error.code && codes.has(error.code as never)) return codes(error.code as never)
    return error.message
  }
}
