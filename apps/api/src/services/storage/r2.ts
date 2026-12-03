import type { R2Bucket, R2PutOptions } from "@cloudflare/workers-types"

type R2PutValue = Parameters<R2Bucket["put"]>[1]

export class R2StorageService {
  constructor(private readonly bucket: R2Bucket) {}

  async put(key: string, value: R2PutValue, options?: R2PutOptions) {
    return this.bucket.put(key, value, options)
  }

  async get(key: string) {
    return this.bucket.get(key)
  }

  async delete(key: string | string[]) {
    return this.bucket.delete(key)
  }
}
