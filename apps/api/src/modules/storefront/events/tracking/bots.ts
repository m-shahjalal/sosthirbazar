/** Crawlers, link previewers and monitors. They never count as visitors and are never sent to an ad platform. */
const BOT_PATTERN = /bot|crawl|spider|slurp|facebookexternalhit|facebot|lighthouse|pingdom|preview|python-requests|curl\/|wget|node-fetch|axios|go-http-client/i

export function isBot(userAgent: string | null | undefined): boolean {
  return userAgent ? BOT_PATTERN.test(userAgent) : false
}
