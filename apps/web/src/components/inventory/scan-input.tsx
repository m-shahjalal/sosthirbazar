import { InputGroup, InputGroupAddon, InputGroupInput } from "@bagdad/ui/elements/input-group"
import { Spinner } from "@bagdad/ui/elements/spinner"
import { ScanBarcodeIcon } from "lucide-react"
import type { ComponentProps, ReactNode, Ref } from "react"

/** A barcode field: the caller handles Enter with onKeyDown, as a scanner sends it. Shows a spinner while busy. */
export function ScanInput({
  inputRef,
  busy,
  disabled,
  children,
  className,
  ...input
}: Omit<ComponentProps<typeof InputGroupInput>, "ref"> & {
  inputRef?: Ref<HTMLInputElement>
  busy?: boolean
  children?: ReactNode
}) {
  return (
    <InputGroup className={className} data-disabled={disabled ? "" : undefined}>
      <InputGroupAddon align="inline-start">
        <ScanBarcodeIcon aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput ref={inputRef} autoComplete="off" disabled={disabled} {...input} />
      {busy ? (
        <InputGroupAddon align="inline-end">
          <Spinner />
        </InputGroupAddon>
      ) : null}
      {children}
    </InputGroup>
  )
}
