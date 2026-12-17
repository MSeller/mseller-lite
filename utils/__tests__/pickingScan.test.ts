import { beforeEach, describe, expect, it, jest } from "@jest/globals";

import { matchScanToCode, resolveScannedProduct } from "../pickingScan";
import { searchProducts } from "../../services/ProductService";

jest.mock("../../services/ProductService", () => ({ searchProducts: jest.fn() }));
const search = searchProducts as jest.MockedFunction<typeof searchProducts>;

describe("matchScanToCode", () => {
  it("matches a product code regardless of case and spaces", () => {
    expect(matchScanToCode(" cas-01 \n", ["GAL-02", "CAS-01"])).toBe("CAS-01");
  });

  it("returns null for an empty scan or an unknown code", () => {
    expect(matchScanToCode("  ", ["CAS-01"])).toBeNull();
    expect(matchScanToCode("XYZ", ["CAS-01"])).toBeNull();
  });
});

describe("resolveScannedProduct", () => {
  beforeEach(() => {
    search.mockReset();
  });

  it("uses the code directly without a catalog lookup", async () => {
    await expect(resolveScannedProduct("CAS-01", ["CAS-01"])).resolves.toBe("CAS-01");
    expect(search).not.toHaveBeenCalled();
  });

  it("maps a barcode to the route product through the catalog", async () => {
    search.mockResolvedValue({ data: [{ codigo: "OTRO" }, { codigo: "GAL-02" }] } as any);
    await expect(resolveScannedProduct("7460001000012", ["CAS-01", "GAL-02"])).resolves.toBe("GAL-02");
  });

  it("returns null when the catalog has no such barcode", async () => {
    search.mockRejectedValue(new Error("404"));
    await expect(resolveScannedProduct("000", ["CAS-01"])).resolves.toBeNull();
  });
});
