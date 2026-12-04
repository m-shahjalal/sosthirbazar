import { sql } from "drizzle-orm"

import { attributes, attributeValues, options, optionValues } from "../../../database/schema"
import type { LibraryConfig } from "./library-schema"

export const optionConfig: LibraryConfig = {
  path: "options",
  noun: "option",
  table: options,
  valueTable: optionValues,
  ownerColumn: optionValues.optionId,
  ownerKey: "optionId",
  entryUses: sql<number>`(select count(*) from product_options where product_options.option_id = options.id)`,
  valueUses: sql<number>`(select count(*) from variant_option_values where variant_option_values.option_value_id = option_values.id)`,
  isFilter: false,
}

export const attributeConfig: LibraryConfig = {
  path: "attributes",
  noun: "attribute",
  table: attributes as unknown as typeof options,
  valueTable: attributeValues as unknown as typeof optionValues,
  ownerColumn: attributeValues.attributeId,
  ownerKey: "attributeId",
  entryUses: sql<number>`(select count(*) from product_attribute_values where product_attribute_values.attribute_id = attributes.id)`,
  valueUses: sql<number>`(select count(*) from product_attribute_values where product_attribute_values.attribute_value_id = attribute_values.id)`,
  isFilter: true,
}
