import { searchProducts } from "../services/ProductService";

const normalize = (code: string) => code.trim().toUpperCase();

/** The route product a scan names directly by its code, or null. */
export const matchScanToCode = (scan: string, codes: Iterable<string>): string | null => {
  const wanted = normalize(scan);
  if (!wanted) return null;
  for (const code of codes) {
    if (normalize(code) === wanted) return code;
  }
  return null;
};

/**
 * The route product a scan refers to. A label may carry the product code itself (QR) or a
 * barcode; a barcode is looked up in the catalog and its product code matched against the
 * route. Null when the scan is not one of this route's products.
 */
export const resolveScannedProduct = async (
  scan: string,
  codes: string[]
): Promise<string | null> => {
  const direct = matchScanToCode(scan, codes);
  if (direct) return direct;
  try {
    const { data } = await searchProducts(scan.trim());
    for (const product of data ?? []) {
      const match = matchScanToCode(product.codigo ?? "", codes);
      if (match) return match;
    }
  } catch {
    // The lookup answers 404 when nothing matches: not one of ours.
  }
  return null;
};
