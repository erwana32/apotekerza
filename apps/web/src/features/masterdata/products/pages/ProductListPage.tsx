import { useState } from "react";

import { PATHS } from "@/paths";
import { cn } from "@/shared/cn";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { useAuth } from "@/shared/auth/AuthProvider";
import { CreateAction } from "@/shared/components/CreateAction";
import { EditAction } from "@/shared/components/EditAction";
import { PageHeader } from "@/shared/components/PageHeader";
import { RowMenu, type RowMenuItem } from "@/shared/components/RowMenu";
import { downloadCsv } from "@/shared/csv";
import { messageForError } from "@/shared/errorMessages";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import {
  EMPTY_PLACEHOLDER,
  formatDate,
  formatDecimalString,
  formatMoney,
} from "@/shared/format";
import { ColumnPicker } from "@/shared/list/ColumnPicker";
import { FlashNotice } from "@/shared/list/FlashNotice";
import type { ActiveFilter } from "@/shared/list/FilterDialog";
import { ListToolbar } from "@/shared/list/ListToolbar";
import { ListPager } from "@/shared/list/ListPager";
import { usePagedRows } from "@/shared/list/usePagedRows";
import { useColumnVisibility, type ColumnDef } from "@/shared/list/useColumnVisibility";
import { useDebouncedValue } from "@/shared/useDebouncedValue";
import type { Product } from "@/shared/api/types";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent } from "@/shared/ui/Card";
import { Dialog } from "@/shared/ui/Dialog";
import { Label } from "@/shared/ui/Label";
import { Select } from "@/shared/ui/Select";
import { Spinner } from "@/shared/ui/Spinner";
import { TextLink } from "@/shared/ui/TextLink";
import { ListError } from "@/shared/list/ListError";
import { ListEmpty } from "@/shared/list/ListEmpty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  SortableHeaderCell,
  TableRow, NumberCell
} from "@/shared/ui/Table";

import { PriceRangeFilter } from "../components/PriceRangeFilter";
import { ProductCategoryFilter, type CategoryChoice } from "../components/ProductCategoryFilter";
import { ProductRackFilter } from "../components/ProductRackFilter";
import { PrescriptionWarning } from "../components/PrescriptionWarning";
import { needsPrescriptionWarning } from "../prescription";
import { useProductList, useSetProductSold, type ProductListParams } from "../hooks/useProducts";
import { isInvertedRange, NO_RANGE, priceRangeLabel, type PriceRange } from "../priceRange";
import { categoriesLabel } from "../productMasters";
import { DRUG_CLASS_LABELS, DRUG_CLASS_OPTIONS, PRODUCT_TYPE_OPTIONS } from "../productLabels";
import { allUnitsLabel, mainSellingPrice, smallestUnit } from "../productUnits";

type StatusFilter = "" | "true" | "false";

/**
 * The columns of the list. Nine are on screen at first; the others are one click
 * away under "Kolom" (the choice is remembered per browser). The CSV export
 * always carries all of them. Name and Aksi are always shown.
 */
const COLUMNS: ColumnDef[] = [
  { id: "no", label: "No.", defaultVisible: true, locked: true },
  { id: "name", label: "Nama", defaultVisible: true, locked: true },
  { id: "code", label: "SKU", defaultVisible: false },
  { id: "barcode", label: "Barcode", defaultVisible: false },
  { id: "manufacturer", label: "Pabrik", defaultVisible: true },
  { id: "smallestUnit", label: "Satuan terkecil", defaultVisible: false },
  { id: "allUnits", label: "Semua satuan", defaultVisible: true },
  { id: "categories", label: "Kategori", defaultVisible: false },
  { id: "referenceCost", label: "Harga pokok acuan", defaultVisible: false },
  { id: "het", label: "HET", defaultVisible: false },
  { id: "mainPrice", label: "Harga jual utama", defaultVisible: true },
  { id: "rack", label: "Rak", defaultVisible: true },
  { id: "minStock", label: "Stok minimum", defaultVisible: false },
  { id: "status", label: "Status", defaultVisible: true },
  { id: "drugClass", label: "Golongan obat", defaultVisible: true },
  { id: "createdAt", label: "Dibuat", defaultVisible: false },
  { id: "updatedBy", label: "Diubah oleh", defaultVisible: false },
  { id: "actions", label: "Aksi", defaultVisible: true, locked: true },
];

/** The columns the server can sort by. */
const SORTABLE: Record<string, NonNullable<ProductListParams["sort"]>> = {
  name: "name",
  mainPrice: "sellingPrice",
  referenceCost: "referenceCost",
};

/** Columns whose figures are right-aligned. */
const NUMERIC_COLUMNS = new Set(["no", "referenceCost", "het", "mainPrice", "minStock", "actions"]);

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
  // The id goes to the server; the name is kept for the chip, so the categories need not be loaded again.
  const [category, setCategory] = useState<CategoryChoice | null>(null);
  const [rack, setRack] = useState<{ id: string; name: string } | null>(null);
  const [sellingPrice, setSellingPrice] = useState<PriceRange>(NO_RANGE);
  const [referenceCost, setReferenceCost] = useState<PriceRange>(NO_RANGE);
  // Null is the default order, by SKU.
  const [sort, setSort] = useState<{ column: string; order: "asc" | "desc" } | null>(null);
  const sellingChip = priceRangeLabel("Harga jual", sellingPrice);
  const costChip = priceRangeLabel("Harga pokok", referenceCost);
  const hasFilter = Boolean(
    search || productType || drugClass || status || category || rack || sellingChip || costChip,
  );
  const resetFilterFields = () => {
    setProductType("");
    setDrugClass("");
    setStatus("");
    setCategory(null);
    setRack(null);
    setSellingPrice(NO_RANGE);
    setReferenceCost(NO_RANGE);
  };
  const resetFilters = () => {
    setSearch("");
    resetFilterFields();
  };
  const debouncedSearch = useDebouncedValue(search);
  // Typing a price fetches once the user pauses, like the search box.
  const selling = useDebouncedValue(sellingPrice);
  const cost = useDebouncedValue(referenceCost);
  const columns = useColumnVisibility("apotekerza.list.products.columns", COLUMNS);
  const show = columns.isVisible;
  // Hiding the sorted column goes back to the default order: an order that cannot be seen would puzzle.
  const activeSort = sort && show(sort.column) ? sort : null;
  const params: ProductListParams = {
    search: debouncedSearch,
    productType: productType ? (productType as ProductListParams["productType"]) : undefined,
    drugClass: drugClass ? (drugClass as ProductListParams["drugClass"]) : undefined,
    isSold: status === "" ? undefined : status === "true",
    categoryId: category?.id,
    rackId: rack?.id,
    sort: activeSort ? SORTABLE[activeSort.column] : undefined,
    order: activeSort?.order,
    ...(isInvertedRange(selling)
      ? {}
      : { minSellingPrice: selling.min || undefined, maxSellingPrice: selling.max || undefined }),
    ...(isInvertedRange(cost)
      ? {}
      : { minReferenceCost: cost.min || undefined, maxReferenceCost: cost.max || undefined }),
  };
  // Ascending, then descending, then back to the default order.
  const toggleSort = (column: string) =>
    setSort(
      activeSort?.column !== column
        ? { column, order: "asc" }
        : activeSort.order === "asc"
          ? { column, order: "desc" }
          : null,
    );
  const query = useProductList(params);
  const products = query.data?.pages.flatMap((page) => page.items) ?? [];
  const { hasPermission } = useAuth();
  const setSold = useSetProductSold();
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [confirmProduct, setConfirmProduct] = useState<Product | null>(null);
  const [confirmError, setConfirmError] = useState("");
  const [notice, setNotice] = useState("");
  const pager = usePagedRows({
    rows: products,
    // While the previous rows stand in, their "more pages" says nothing about the new list.
    hasMore: !query.isPlaceholderData && Boolean(query.hasNextPage),
    isFetchingMore: query.isFetchingNextPage,
    fetchMore: () => void query.fetchNextPage(),
    resetKey: JSON.stringify(params),
  });

  // Only actions the user may take; with neither permission there is no "⋮" at all.
  const rowItems = (product: Product): RowMenuItem[] => {
    const items: RowMenuItem[] = [];
    if (hasPermission("id.audit.read")) {
      items.push({ label: "Riwayat", onSelect: () => setHistoryProduct(product) });
    }
    if (hasPermission("ms.product.write")) {
      items.push({
        label: product.isSold ? "Nonaktifkan" : "Aktifkan",
        onSelect: () => {
          setConfirmError("");
          setConfirmProduct(product);
        },
      });
    }
    return items;
  };

  const confirmChange = async () => {
    if (!confirmProduct) {
      return;
    }
    const { id, name, isSold } = confirmProduct;
    const next = !isSold;
    try {
      await setSold.mutateAsync({ productId: id, isSold: next });
      setConfirmProduct(null);
      setNotice(next ? `Produk "${name}" kini dijual.` : `Produk "${name}" kini tidak dijual.`);
    } catch (error) {
      setConfirmError(messageForError(error));
    }
  };

  const exportCsv = () => {
    downloadCsv(
      "master-produk.csv",
      [
        "Nama",
        "SKU",
        "Barcode",
        "Pabrik",
        "Kategori",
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
        product.categories.map((entry) => entry.name).join(", "),
        smallestUnit(product.units)?.unitName ?? "",
        allUnitsLabel(product.units),
        product.referenceCostAmount,
        product.hetAmount ?? "",
        mainSellingPrice(product) ?? "",
        product.rack?.name ?? "",
        product.minStock ?? "",
        product.isSold ? "Dijual" : "Tidak dijual",
        product.drugClass ? DRUG_CLASS_LABELS[product.drugClass] : "",
        formatDate(product.createdAt),
        product.updatedBy?.displayName ?? "Sistem",
      ]),
    );
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Produk"
        actions={
          <PermissionGate permission="ms.product.write">
            <CreateAction to={PATHS.masterdata.products.create} label="Produk baru" />
          </PermissionGate>
        }
      />

      {/* A row action stays on the list, so its message is kept by this screen instead of the router. */}
      {notice ? <FlashNotice message={notice} onDismiss={() => setNotice("")} /> : <FlashNotice />}

      <ListToolbar
        search={{
          value: search,
          onChange: setSearch,
          label: "Cari produk",
          placeholder: "Nama, SKU, barcode, pabrik, zat aktif",
        }}
        searchAction={
          <ColumnPicker
            columns={COLUMNS}
            isVisible={columns.isVisible}
            onToggle={columns.toggle}
            onSetAll={columns.setAll}
            onReset={columns.reset}
          />
        }
        filter={{
          onReset: resetFilterFields,
          active: [
            productType && {
              key: "type",
              label: `Jenis: ${PRODUCT_TYPE_OPTIONS.find((option) => option.value === productType)?.label ?? productType}`,
              onRemove: () => setProductType(""),
            },
            drugClass && {
              key: "drug-class",
              label: `Golongan obat: ${DRUG_CLASS_OPTIONS.find((option) => option.value === drugClass)?.label ?? drugClass}`,
              onRemove: () => setDrugClass(""),
            },
            status && {
              key: "status",
              label: `Status: ${status === "true" ? "Dijual" : "Tidak dijual"}`,
              onRemove: () => setStatus(""),
            },
            category && {
              key: "category",
              label: `Kategori: ${category.name}`,
              onRemove: () => setCategory(null),
            },
            sellingChip && {
              key: "selling-price",
              label: sellingChip,
              onRemove: () => setSellingPrice(NO_RANGE),
            },
            costChip && {
              key: "reference-cost",
              label: costChip,
              onRemove: () => setReferenceCost(NO_RANGE),
            },
            rack && {
              key: "rack",
              label: `Rak: ${rack.name}`,
              onRemove: () => setRack(null),
            },
          ].filter((item): item is ActiveFilter => Boolean(item)),
          fields: (
            <>
              <div>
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
              <div>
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
              {/* Without ms.category.read the field is not shown, and the categories are never requested. */}
              <PermissionGate permission="ms.category.read">
                <ProductCategoryFilter value={category?.id ?? ""} onChange={setCategory} />
              </PermissionGate>
              {/* Without ms.rack.read the field is not shown, and the racks are never requested. */}
              <PermissionGate permission="ms.rack.read">
                <ProductRackFilter value={rack?.id ?? ""} onChange={setRack} />
              </PermissionGate>
              <div>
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
              <PriceRangeFilter id="selling-price" label="Harga jual" value={sellingPrice} onChange={setSellingPrice} />
              <PriceRangeFilter id="reference-cost" label="Harga pokok" value={referenceCost} onChange={setReferenceCost} />
            </>
          ),
        }}
        onExportCsv={exportCsv}
        exportDisabled={products.length === 0}
      />

      {query.isLoading ? (
        <Spinner label="Memuat produk…" />
      ) : query.isError ? (
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Card
          aria-busy={query.isPlaceholderData}
          className={cn(
            "flex min-h-0 flex-col overflow-hidden transition-opacity delay-200",
            query.isPlaceholderData && "opacity-60",
          )}
        >
          <CardContent className="flex min-h-0 flex-col p-0">
            {products.length === 0 ? (
              <ListEmpty
                noun="produk"
                hasFilter={hasFilter}
                onReset={resetFilters}
                create={
                  <PermissionGate permission="ms.product.write">
                    <CreateAction to={PATHS.masterdata.products.create} label="Produk baru" variant="secondary" />
                  </PermissionGate>
                }
              />
            ) : (
              <Table stickyHeader scrollX fill>
                <TableHead>
                  <TableRow>
                    {COLUMNS.filter((column) => show(column.id)).map((column) => {
                      const className = cn(
                        NUMERIC_COLUMNS.has(column.id) && "text-right",
                        column.id === "no" && "w-14 min-w-14",
                      );
                      return SORTABLE[column.id] ? (
                        <SortableHeaderCell
                          key={column.id}
                          className={className}
                          direction={activeSort?.column === column.id ? activeSort.order : undefined}
                          onSort={() => toggleSort(column.id)}
                        >
                          {column.label}
                        </SortableHeaderCell>
                      ) : (
                        <TableHeaderCell key={column.id} className={className}>
                          {column.label}
                        </TableHeaderCell>
                      );
                    })}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pager.rows.map((product, index) => (
                    <TableRow key={product.id}>
                      <NumberCell index={pager.offset + index} />
                      <TableCell>
                        <TextLink to={PATHS.masterdata.products.detail(product.id)}
                        >
                          {product.name}
                        </TextLink>
                        {/* The SKU sits under the name unless it has a column of its own (it saves a wide column). */}
                        {!show("code") && (
                          <span className="block text-xs text-ink-muted">{product.code}</span>
                        )}
                      </TableCell>
                      {show("code") && <TableCell>{product.code}</TableCell>}
                      {show("barcode") && (
                        <TableCell>{product.barcode ?? EMPTY_PLACEHOLDER}</TableCell>
                      )}
                      {show("manufacturer") && (
                        <TableCell>{product.manufacturer ?? EMPTY_PLACEHOLDER}</TableCell>
                      )}
                      {show("smallestUnit") && (
                        <TableCell>
                          {smallestUnit(product.units)?.unitName ?? EMPTY_PLACEHOLDER}
                        </TableCell>
                      )}
                      {show("allUnits") && <TableCell>{allUnitsLabel(product.units)}</TableCell>}
                      {show("categories") && <TableCell>{categoriesLabel(product.categories)}</TableCell>}
                      {show("referenceCost") && (
                        <TableCell className="text-right tabular-nums">
                          {formatMoney(product.referenceCostAmount)}
                        </TableCell>
                      )}
                      {show("het") && (
                        <TableCell className="text-right tabular-nums">
                          {formatMoney(product.hetAmount)}
                        </TableCell>
                      )}
                      {show("mainPrice") && (
                        <TableCell className="text-right tabular-nums">
                          {formatMoney(mainSellingPrice(product))}
                        </TableCell>
                      )}
                      {show("rack") && <TableCell>{product.rack?.name ?? EMPTY_PLACEHOLDER}</TableCell>}
                      {show("minStock") && (
                        <TableCell className="text-right tabular-nums">
                          {formatDecimalString(product.minStock)}
                        </TableCell>
                      )}
                      {show("status") && (
                        <TableCell>
                          <Badge tone={product.isSold ? "success" : "neutral"}>
                            {product.isSold ? "Dijual" : "Tidak dijual"}
                          </Badge>
                        </TableCell>
                      )}
                      {show("drugClass") && (
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5">
                            {product.drugClass
                              ? DRUG_CLASS_LABELS[product.drugClass]
                              : EMPTY_PLACEHOLDER}
                            {needsPrescriptionWarning(product.drugClass, product.requiresPrescription) && (
                              <PrescriptionWarning compact />
                            )}
                          </span>
                        </TableCell>
                      )}
                      {show("createdAt") && <TableCell>{formatDate(product.createdAt)}</TableCell>}
                      {show("updatedBy") && (
                        <TableCell>{product.updatedBy?.displayName ?? "Sistem"}</TableCell>
                      )}
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1 print:hidden">
                          <PermissionGate permission="ms.product.write">
                            <EditAction compact to={PATHS.masterdata.products.edit(product.id)} subject={product.name} />
                          </PermissionGate>
                          <RowMenu label={`Opsi untuk ${product.name}`} items={rowItems(product)} />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      <ListPager pager={pager} />

      <Dialog
        open={historyProduct !== null}
        title="Riwayat produk"
        onClose={() => setHistoryProduct(null)}
        className="max-w-2xl"
      >
        {historyProduct && <HistoryPanel entity="product" entityId={historyProduct.id} />}
      </Dialog>

      <Dialog
        open={confirmProduct !== null}
        title={confirmProduct?.isSold ? "Nonaktifkan produk" : "Aktifkan produk"}
        onClose={() => {
          if (!setSold.isPending) {
            setConfirmProduct(null);
          }
        }}
        busy={setSold.isPending}
      >
        <div className="space-y-4">
          <p className="text-sm text-ink">
            {confirmProduct?.isSold
              ? `Produk "${confirmProduct.name}" akan disembunyikan dari POS dan berstatus "Tidak dijual". Produk tidak dihapus dan dapat diaktifkan kembali.`
              : `Produk "${confirmProduct?.name ?? ""}" akan tersedia kembali di POS dengan status "Dijual".`}
          </p>
          {confirmError && <Alert>{confirmError}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" disabled={setSold.isPending} onClick={() => setConfirmProduct(null)}>
              Batal
            </Button>
            <Button loading={setSold.isPending} onClick={() => void confirmChange()}>
              {confirmProduct?.isSold ? "Nonaktifkan" : "Aktifkan"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
