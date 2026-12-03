import { Hono } from "hono"

import type { AppEnv } from "../../lib/types"
import { R2StorageService } from "../../services/storage/r2"

const maxUploadBytes = 5 * 1024 * 1024
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"])

function startsWith(bytes: Uint8Array, signature: number[], offset = 0) {
  return signature.every((value, index) => bytes[offset + index] === value)
}

/** Detects an allowed image type from its magic bytes. */
function sniffImage(bytes: Uint8Array): { type: string; ext: string } | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { type: "image/jpeg", ext: "jpg" }
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { type: "image/png", ext: "png" }
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return { type: "image/webp", ext: "webp" }
  }
  // AVIF: an ISO BMFF "ftyp" box with the avif or avis brand.
  if (startsWith(bytes, [0x66, 0x74, 0x79, 0x70], 4) && (startsWith(bytes, [0x61, 0x76, 0x69, 0x66], 8) || startsWith(bytes, [0x61, 0x76, 0x69, 0x73], 8))) {
    return { type: "image/avif", ext: "avif" }
  }
  return null
}

export const mediaModule = new Hono<AppEnv>()
  .get("/:key{.+}", async (c) => {
    const key = c.req.param("key")
    const r2 = new R2StorageService(c.env.BUCKET)
    const object = await r2.get(key)

    if (!object) {
      return c.json({ error: "Not found" }, 404)
    }

    const responseInit: ResponseInit = {
      headers: {
        "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
        "etag": object.httpEtag,
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    }

    return new Response(object.body as ReadableStream, responseInit)
  })
  .post("/upload", async (c) => {
    // Auth is applied at mount level (modules/index.ts): any signed-in user may upload.
    const formData = await c.req.formData()
    const file = formData.get("file")

    if (!(file instanceof File)) {
      return c.json({ error: "File is required", code: "FILE_REQUIRED" }, 400)
    }
    if (file.size > maxUploadBytes) {
      return c.json({ error: "File is too large (max 5 MB)", code: "FILE_TOO_LARGE" }, 413)
    }

    const bytes = await file.arrayBuffer()
    // Trust the bytes, not the client-declared type or the file name.
    const detected = sniffImage(new Uint8Array(bytes))
    if (!detected || !allowedImageTypes.has(file.type) || detected.type !== file.type) {
      return c.json({ error: "Only JPEG, PNG, WebP and AVIF images are allowed", code: "UNSUPPORTED_MEDIA_TYPE" }, 415)
    }

    const key = `products/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${detected.ext}`
    const r2 = new R2StorageService(c.env.BUCKET)

    await r2.put(key, bytes, { httpMetadata: { contentType: detected.type } })

    return c.json({ key, url: `/media/${key}` }, 201)
  })
