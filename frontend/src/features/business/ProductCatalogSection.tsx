import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAuth } from "@/features/auth/AuthContext";
import { formatInrFromPaise, paiseToInrInput, parseInrToPaise } from "@/lib/utils";
import { ApiRequestError } from "@/services/apiClient";
import {
  createProduct,
  deleteProduct,
  listProducts,
  updateProduct,
} from "@/services/businessApi";
import type { ProductRecord } from "@/types/api";

interface ProductCatalogSectionProps {
  businessId: string;
  businessName: string;
}

export function ProductCatalogSection({
  businessId,
  businessName,
}: ProductCatalogSectionProps) {
  const { accessToken, notifySessionExpired } = useAuth();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [sellingInr, setSellingInr] = useState("");
  const [costInr, setCostInr] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);

  const fetchCatalog = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken) return;
      setLoading(true);
      setLoadError(null);
      try {
        const items = await listProducts(accessToken, businessId, { signal });
        setProducts(items);
        setLoading(false);
      } catch (err: unknown) {
        if (signal?.aborted) return;
        setLoading(false);
        if (err instanceof ApiRequestError) {
          if (err.status === 401) {
            await notifySessionExpired(err.message);
            return;
          }
          setLoadError(err.message);
          return;
        }
        setLoadError("Unable to load products for this business.");
      }
    },
    [accessToken, businessId, notifySessionExpired],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchCatalog(controller.signal);
    return () => controller.abort();
  }, [fetchCatalog]);

  const openCreateForm = () => {
    setEditingProduct(null);
    setName("");
    setCategory("");
    setSellingInr("");
    setCostInr("");
    setDescription("");
    setIsActive(true);
    setFormError(null);
    setActionNotice(null);
    setFormOpen(true);
  };

  const openEditForm = (product: ProductRecord) => {
    setEditingProduct(product);
    setName(product.name);
    setCategory(product.category);
    setSellingInr(paiseToInrInput(product.selling_price_paise));
    setCostInr(paiseToInrInput(product.variable_cost_paise));
    setDescription(product.description);
    setIsActive(product.is_active);
    setFormError(null);
    setActionNotice(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingProduct(null);
    setFormError(null);
  };

  const parsedSellingPaise = parseInrToPaise(sellingInr);
  const parsedCostPaise = parseInrToPaise(costInr);
  const previewProfitPaise =
    parsedSellingPaise !== null && parsedCostPaise !== null
      ? parsedSellingPaise - parsedCostPaise
      : null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || !accessToken) return;
    setFormError(null);
    setActionNotice(null);

    if (!name.trim()) {
      setFormError("Please enter a product or service name.");
      return;
    }
    if (parsedSellingPaise === null) {
      setFormError("Enter a valid non-negative selling price in INR.");
      return;
    }
    if (parsedCostPaise === null) {
      setFormError("Enter a valid non-negative variable unit cost in INR.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingProduct) {
        const updated = await updateProduct(accessToken, editingProduct.id, {
          name: name.trim(),
          category: category.trim(),
          description: description.trim(),
          selling_price_paise: parsedSellingPaise,
          variable_cost_paise: parsedCostPaise,
          is_active: isActive,
        });
        setProducts((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
        setActionNotice(`Updated "${updated.name}".`);
      } else {
        const created = await createProduct(accessToken, {
          business_id: businessId,
          name: name.trim(),
          category: category.trim(),
          description: description.trim(),
          selling_price_paise: parsedSellingPaise,
          variable_cost_paise: parsedCostPaise,
          is_active: isActive,
        });
        setProducts((prev) => [created, ...prev]);
        setActionNotice(`Added "${created.name}" to ${businessName}.`);
      }
      setSubmitting(false);
      closeForm();
    } catch (err: unknown) {
      setSubmitting(false);
      if (err instanceof ApiRequestError) {
        if (err.status === 401) {
          await notifySessionExpired(err.message);
          return;
        }
        setFormError(err.message);
        return;
      }
      setFormError("Could not save product. Please try again.");
    }
  };

  const handleToggleActive = async (product: ProductRecord) => {
    if (!accessToken || busyProductId) return;
    setBusyProductId(product.id);
    setActionNotice(null);
    try {
      const updated = await updateProduct(accessToken, product.id, {
        is_active: !product.is_active,
      });
      setProducts((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        await notifySessionExpired(err.message);
      } else {
        setLoadError(
          err instanceof Error ? err.message : "Could not update product availability.",
        );
      }
    } finally {
      setBusyProductId(null);
    }
  };

  const handleConfirmDelete = async (productId: string) => {
    if (!accessToken || busyProductId) return;
    setBusyProductId(productId);
    setActionNotice(null);
    try {
      await deleteProduct(accessToken, productId);
      setProducts((prev) => prev.filter((item) => item.id !== productId));
      setConfirmDeleteId(null);
      setActionNotice("Product removed from catalog.");
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.status === 401) {
        await notifySessionExpired(err.message);
      } else {
        setLoadError(err instanceof Error ? err.message : "Could not delete product.");
      }
    } finally {
      setBusyProductId(null);
    }
  };

  const activeCount = products.filter((p) => p.is_active).length;

  return (
    <section id="products" className="rounded-lg border border-[#E5E7EB] bg-white p-6">
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-semibold text-[#171717]">Product & service catalog</h2>
            <StatusBadge tone="neutral">
              {products.length} total · {activeCount} active
            </StatusBadge>
          </div>
          <p className="mt-0.5 text-xs text-[#737373]">
            Unit selling prices and variable costs power profit-safe discounts and tailored
            campaign suggestions.
          </p>
        </div>

        {!formOpen && (
          <Button type="button" variant="primary" size="sm" onClick={openCreateForm}>
            <Plus className="h-4 w-4" />
            Add product
          </Button>
        )}
      </div>

      {actionNotice && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-md border border-[#C6DFCA] bg-[#EAF2EB] px-3.5 py-2.5 text-xs text-[#166534]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="mt-4 rounded-md border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2.5 text-xs text-[#991B1B]"
        >
          {loadError}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-5 rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-4 space-y-4"
          noValidate
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#171717]">
              {editingProduct ? `Edit "${editingProduct.name}"` : "Add new product or service"}
            </h3>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-md border border-[#FECACA] bg-[#FEE2E2] px-3 py-2 text-xs text-[#991B1B]"
            >
              {formError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="prod-name" className="block text-xs font-medium text-[#171717]">
                Product / service name <span className="text-[#B91C1C]">*</span>
              </label>
              <Input
                id="prod-name"
                placeholder="e.g. Masala Chai Party Flask (1L)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-category" className="block text-xs font-medium text-[#171717]">
                Category
              </label>
              <Input
                id="prod-category"
                placeholder="e.g. Beverages, Apparel, Hair Care"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                maxLength={80}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-price" className="block text-xs font-medium text-[#171717]">
                Selling price per unit (INR) <span className="text-[#B91C1C]">*</span>
              </label>
              <Input
                id="prod-price"
                inputMode="decimal"
                placeholder="250"
                value={sellingInr}
                onChange={(e) => setSellingInr(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-cost" className="block text-xs font-medium text-[#171717]">
                Variable cost per unit (INR) <span className="text-[#B91C1C]">*</span>
              </label>
              <Input
                id="prod-cost"
                inputMode="decimal"
                placeholder="95"
                value={costInr}
                onChange={(e) => setCostInr(e.target.value)}
                required
              />
            </div>
          </div>

          {previewProfitPaise !== null && (
            <div
              className={
                previewProfitPaise > 0
                  ? "rounded-md border border-[#C6DFCA] bg-[#EAF2EB] px-3 py-2 text-xs text-[#166534] tabular-nums"
                  : "flex items-center gap-2 rounded-md border border-[#FDE68A] bg-[#FEF3C7] px-3 py-2 text-xs text-[#92400E] tabular-nums"
              }
            >
              {previewProfitPaise <= 0 && <AlertTriangle className="h-4 w-4 shrink-0" />}
              <span>
                Estimated unit gross profit: {formatInrFromPaise(previewProfitPaise)}
                {previewProfitPaise <= 0
                  ? " — Variable cost equals or exceeds selling price; discounts will incur a unit loss."
                  : ""}
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="prod-desc" className="block text-xs font-medium text-[#171717]">
              Description & selling points
            </label>
            <Input
              id="prod-desc"
              placeholder="e.g. Freshly brewed ginger-cardamom tea, serves 5–6 cups"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={1000}
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#171717] cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-[#E5E7EB] accent-[#166534]"
            />
            Available for active marketing campaigns
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting
                ? "Saving..."
                : editingProduct
                  ? "Update product"
                  : "Save product"}
            </Button>
          </div>
        </form>
      )}

      {/* Product list */}
      <div className="mt-5">
        {loading ? (
          <div className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-4 py-8 text-center text-sm text-[#737373]">
            Loading product catalog...
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[#E5E7EB] bg-[#F8F9FB] px-4 py-10 text-center">
            <Package className="h-6 w-6 text-[#737373]" />
            <h3 className="mt-2.5 text-sm font-medium text-[#171717]">
              No products in {businessName} yet
            </h3>
            <p className="mt-1 max-w-md text-xs text-[#737373]">
              Add at least one product or service with its selling price and unit cost to prepare
              for campaigns and profit-safe offer calculations.
            </p>
            {!formOpen && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={openCreateForm}
              >
                <Plus className="h-3.5 w-3.5" />
                Add first product
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-xs font-medium text-[#737373]">
                    <th className="py-2.5 pr-4">Product</th>
                    <th className="px-3 py-2.5 text-right">Selling price</th>
                    <th className="px-3 py-2.5 text-right">Unit cost</th>
                    <th className="px-3 py-2.5 text-right">Unit profit & margin</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="py-2.5 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {products.map((product) => (
                    <tr key={product.id} className="align-middle">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-[#171717]">{product.name}</p>
                        <p className="text-xs text-[#737373]">
                          {product.category || "Uncategorized"}
                          {product.description ? ` · ${product.description}` : ""}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-medium text-[#171717] tabular-nums">
                        {formatInrFromPaise(product.selling_price_paise)}
                      </td>
                      <td className="px-3 py-3 text-right text-[#525252] tabular-nums">
                        {formatInrFromPaise(product.variable_cost_paise)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        <span
                          className={
                            product.unit_gross_profit_paise > 0
                              ? "font-medium text-[#166534]"
                              : "font-medium text-[#92400E]"
                          }
                        >
                          {formatInrFromPaise(product.unit_gross_profit_paise)}
                        </span>
                        <span className="ml-1.5 text-xs text-[#737373]">
                          {product.unit_gross_margin_pct !== null
                            ? `(${product.unit_gross_margin_pct.toFixed(1)}%)`
                            : "(—)"}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(product)}
                          disabled={busyProductId === product.id}
                          className="cursor-pointer"
                          title="Click to toggle active status"
                        >
                          <StatusBadge tone={product.is_active ? "accent" : "neutral"}>
                            {product.is_active ? "Active" : "Inactive"}
                          </StatusBadge>
                        </button>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        {confirmDeleteId === product.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleConfirmDelete(product.id)}
                              disabled={busyProductId === product.id}
                              className="border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2]"
                            >
                              Confirm
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Edit ${product.name}`}
                              onClick={() => openEditForm(product)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete ${product.name}`}
                              onClick={() => setConfirmDeleteId(product.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked cards (zero horizontal overflow) */}
            <div className="space-y-3 md:hidden">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#171717]">
                        {product.name}
                      </p>
                      <p className="text-xs text-[#737373]">
                        {product.category || "Uncategorized"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(product)}
                      disabled={busyProductId === product.id}
                    >
                      <StatusBadge tone={product.is_active ? "accent" : "neutral"}>
                        {product.is_active ? "Active" : "Inactive"}
                      </StatusBadge>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-t border-[#E5E7EB] pt-2 text-xs tabular-nums">
                    <div>
                      <p className="text-[#737373]">Price</p>
                      <p className="font-medium text-[#171717]">
                        {formatInrFromPaise(product.selling_price_paise)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#737373]">Cost</p>
                      <p className="text-[#525252]">
                        {formatInrFromPaise(product.variable_cost_paise)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#737373]">Profit</p>
                      <p className="font-medium text-[#166534]">
                        {formatInrFromPaise(product.unit_gross_profit_paise)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] pt-2">
                    {confirmDeleteId === product.id ? (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleConfirmDelete(product.id)}
                          disabled={busyProductId === product.id}
                          className="border-[#FECACA] text-[#991B1B]"
                        >
                          Confirm delete
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditForm(product)}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setConfirmDeleteId(product.id)}
                        >
                          Delete
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
