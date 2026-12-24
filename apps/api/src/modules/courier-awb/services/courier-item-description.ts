/**
 * What the courier's "product description" says for a parcel (owner,
 * 2026-12-23).
 *
 * The client's GST team reconciles sales from the courier's own CSV
 * export, and Delhivery's export has no SKU column: its one product field
 * is this description. Before Skydrop the client booked in the courier
 * panel and that field read `<SKU>(<qty>)` — "Food Supplement(NHS)(1)",
 * "Elite Collagen(2)" — the client's own SKU with the quantity in
 * brackets. Skydrop sent `<catalogue product name> x<qty>` instead, so
 * one export held two spellings of every product and the audit could
 * not match them.
 *
 * So it is the SKU exactly as the client keeps it — the same text the
 * CSV upload matches on — followed by the quantity in brackets, and
 * lines are joined with ", " (comma, never ';', which Delhivery refuses).
 */
export function courierItemDescription(
  items: ReadonlyArray<{
    readonly skuCode?: string | null;
    readonly productName?: string | null;
    readonly quantity: number;
  }>,
): string {
  return items
    .map((i) => {
      // A line always carries its SKU; the name is only a guard so a line
      // without one still says what it is rather than "(1)".
      const sku = (i.skuCode ?? '').trim();
      return `${sku !== '' ? sku : (i.productName ?? '').trim()}(${i.quantity})`;
    })
    .join(', ');
}

/**
 * The product NAME a courier stores for one line (owner, 2026-12-24).
 *
 * Shiprocket keeps a name and a SKU per item, and its panel and exports
 * show the name first. Sending the catalogue name ("Elite Collagen") put
 * a second spelling beside the client's SKU ("Coffee") in the same export
 * — the GST mismatch fixed for Delhivery on 2026-12-23. So the name is the
 * client's SKU too; the catalogue name is only the fallback for a line
 * that somehow has no SKU.
 */
export function courierItemName(item: {
  readonly skuCode?: string | null;
  readonly productName?: string | null;
}): string {
  const sku = (item.skuCode ?? '').trim();
  return sku !== '' ? sku : (item.productName ?? '').trim();
}
