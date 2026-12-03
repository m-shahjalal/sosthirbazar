/** One text message. `to` is E.164 (+8801...). */
export interface SmsMessage {
  to: string
  text: string
}

/**
 * What the API needs from an SMS vendor. A new vendor is one file that implements this and one line in `providers`.
 * `send` resolves when the vendor accepted the message and throws when it did not (the caller maps that to 502 SMS_FAILED).
 */
export interface SmsProvider {
  readonly name: string
  send(message: SmsMessage): Promise<void>
}

export class SmsDeliveryError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = "SmsDeliveryError"
  }
}
