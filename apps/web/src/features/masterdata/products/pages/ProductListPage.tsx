import { useState } from "react";
import { Link } from "react-router-dom";

import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { PageHeader } from "@/shared/components/PageHeader";
import { downloadCsv } from "@/shared/csv";
import { messageForError } from "@/shared/errorMessages";
import {
  EMPTY_PLACEHOLDER,
  formatDate,
  formatDecimalString,
  formatMoney,
} from "@/shared/format";
import { ListToolbar } from "@/shared/list/ListToolbar";
import { LoadMore } from "@/shared/list/LoadMore";
import { useDebouncedValue } from "@/shared/useDebouncedValue";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent } from "@/shared/ui/Card";
import { Label } from "@/shared/ui/Label";
import { Select } from "@/shared/ui/Select";
import { EmptyState, Spinner } from "@/shared/ui/Spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/shared/ui/Table";

import { useProductList, type ProductListParams } from "../hooks/useProducts";
import { DRUG_CLASS_LABELS, DRUG_CLASS_OPTIONS, PRODUCT_TYPE_OPTIONS } from "../productLabels";
import { allUnitsLabel, mainSellingPrice, smallestUnit } from "../productUnits";

type StatusFilter = "" | "true" | "false";

/**
 * ProductListPage is the product MASTER list (ADR-0010), not the Product List
 * of Phase 3 which joins stock. Search and all three filters go to the server;
 * CSV export covers the loaded rows and print uses the shared button.
 */
export function ProductListPage() {
  const [search, setSearch] = useState("");
  const [productType, setProductType] = useState("");
  const [drugClass, setDrugClass] = useState("");
  const [status, setStatus] = useState<StatusFilter>("");
  const debouncedSearch = useDebouncedValue(search);
  const params: ProductListParams = {
    search: debouncedSearch,
    productType: productType ? (productType as ProductListParams["productType"]) : undefined,
    drugClass: drugClass ? (drugClass as ProductListParams["drugClass"]) : undefined,
    isSold: status === "" ? undefined : status === "true",
  };
  const query = useProductList(params);
  const products = query.data?.pages.flatMap((page) => page.items) ?? [];

  const exportCsv = () => {
    downloadCsv(
      "master-produk.csv",
      [
        "Nama",
        "SKU",
        "Barcode",
        "Pabrik",
        "Satuan terkecil",
        "Semua satuan",
        "Harga pokok acuan",
        "HET",
        "Harga jual utama",
        "Rak",
        "Stok minimum",
        "Status",
        "Golongan obat",
        "Dibuat",
        "Diubah oleh",
      ],
      products.map((product) => [
        product.name,
        product.code,
        product.barcode ?? "",
        product.manufacturer ?? "",
        smallestUnit(product.units)?.unitName ?? "",
        allUnitsLabel(product.units),
        product.referenceCostAmount,
        product.hetAmount ?? "",
        mainSellingPrice(product) ?? "",
        product.rack ?? "",
        product.minStock ?? "",
        product.isSold ? "Dijual" : "Tidak dijual",
        product.drugClass ? DRUG_CLASS_LABELS[product.drugClass] : "",
        formatDate(product.createdAt),
        product.updatedBy?.displayName ?? "Sistem",
      ]),
    );
  };

  return (
    <div>
      <PageHeader
        title="Produk"
        description="Master produk: definisi barang, satuan, dan harga. Bukan Daftar Produk yang mengikuti stok."
        actions={
          <PermissionGate permission="masterdata.product.write">
            <Button asChild>
              <Link to={PATHS.masterdata.products.create}>Produk baru</Link>
            </Button>
          </PermissionGate>
        }
      />

      <ListToolbar
        search={{
          value: search,
          onChange: setSearch,
          label: "Cari produk",
          placeholder: "Nama, SKU, barcode, pabrik, atau zat aktif",
        }}
        filters={
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="w-full sm:w-40">
              <Label htmlFor="product-type">Jenis</Label>
              <Select
                id="product-type"
                className="mt-1"
                value={productType}
                onChange={(event) => setProductType(event.target.value)}
              >
                <option value="">Semua</option>
                {PRODUCT_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-full sm:w-44">
              <Label htmlFor="product-drug-class">Golongan obat</Label>
              <Select
                id="product-drug-class"
                className="mt-1"
                value={drugClass}
                onChange={(event) => setDrugClass(event.target.value)}
              >
                <option value="">Semua</option>
                {DRUG_CLASS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-full sm:w-40">
              <Label htmlFor="product-status">Status</Label>
              <Select
                id="product-status"
                className="mt-1"
                value={status}
                onChange={(event) => setStatus(event.target.value as StatusFilter)}
              >
                <option value="">Semua</option>
                <option value="true">Dijual</option>
                <option value="false">Tidak dijual</option>
              </Select>
            </div>
          </div>
        }
        onExportCsv={exportCsv}
        exportDisabled={products.length === 0}
      />

      {query.isLoading ? (
        <Spinner label="Memuat produk…" />
      ) : query.isError ? (
        <Alert>{messageForError(query.error)}</Alert>
      ) : (
        <Card>
          <CardContent className="p-0">
            {products.length === 0 ? (
              <EmptyState>
                Belum ada produk. Pilih "Produk baru" untuk menambah produk pertama.
              </EmptyState>
            ) : (
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Nama</TableHeaderCell>
                    <TableHeaderCell>SKU</TableHeaderCell>
                    <TableHeaderCell>Barcode</TableHeaderCell>
                    <TableHeaderCell>Pabrik</TableHeaderCell>
                    <TableHeaderCell>Satuan terkecil</TableHeaderCell>
                    <TableHeaderCell>Semua satuan</TableHeaderCell>
                    <TableHeaderCell className="text-right">Harga pokok acuan</TableHeaderCell>
                    <TableHeaderCell className="text-right">HET</TableHeaderCell>
                    <TableHeaderCell className="text-right">Harga jual utama</TableHeaderCell>
                    <TableHeaderCell>Rak</TableHeaderCell>
                    <TableHeaderCell className="text-right">Stok minimum</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Golongan obat</TableHeaderCell>
                    <TableHeaderCell>Dibuat</TableHeaderCell>
                    <TableHeaderCell>Diubah oleh</TableHeaderCell>
                    <TableHeaderCell className="text-right">Aksi</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {products.map((product) => (
                    <TableRow key={product.id}>
                      <TableCell>
                        <Link
                          className="font-medium text-brand-blue-dark hover:underline"
                          to={PATHS.masterdata.products.detail(product.id)}
                        >
                          {product.name}
                        </Link>
                      </TableCell>
                      <TableCell>{product.code}</TableCell>
                      <TableCell>{product.barcode ?? EMPTY_PLACEHOLDER}</TableCell>
                      <TableCell>{product.manufacturer ?? EMPTY_PLACEHOLDER}</TableCell>
                      <TableCell>
                        {smallestUnit(product.units)?.unitName ?? EMPTY_PLACEHOLDER}
                      </TableCell>
                      <TableCell>{allUnitsLabel(product.units)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(product.referenceCostAmount)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(product.hetAmount)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(mainSellingPrice(product))}
                      </TableCell>
                      <TableCell>{product.rack ?? EMPTY_PLACEHOLDER}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatDecimalString(product.minStock)}
                      </TableCell>
                      <TableCell>
                        <Badge tone={product.isSold ? "success" : "neutral"}>
                          {product.isSold ? "Dijual" : "Tidak dijual"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {product.drugClass ? DRUG_CLASS_LABELS[product.drugClass] : EMPTY_PLACEHOLDER}
                      </TableCell>
                      <TableCell>{formatDate(product.createdAt)}</TableCell>
                      <TableCell>{product.updatedBy?.displayName ?? "Sistem"}</TableCell>
                      <TableCell className="text-right">
                        <PermissionGate permission="masterdata.product.write">
                          <Link
                            className="text-sm font-medium text-brand-blue-dark hover:underline"
                            to={PATHS.masterdata.products.edit(product.id)}
                          >
                            Ubah
                          </Link>
                        </PermissionGate>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      <LoadMore
        hasMore={Boolean(query.hasNextPage)}
        isLoading={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      />
    </div>
  );
}
