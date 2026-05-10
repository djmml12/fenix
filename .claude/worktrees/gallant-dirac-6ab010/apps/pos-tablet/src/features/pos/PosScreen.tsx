import {
  useCallback, useDeferredValue, useEffect, useMemo, useRef, useState,
} from "react";
import {
  DndContext, DragOverlay, PointerSensor, TouchSensor,
  useSensor, useSensors, closestCenter, type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, arrayMove, rectSortingStrategy, useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  BottomSheet, Button, NumKeypad, Spinner, SwipeRow, useToast,
} from "@pos/ui-kit";
import { apiRequest } from "../../services/api";
import { usePullToRefresh } from "../../hooks/usePullToRefresh";
import SplitBillSheet from "./SplitBillSheet";
import "./pos.css";

/* ── Types ────────────────────────────────────────────────── */

interface Product {
  id: number;
  name: string;
  price: number | string;
  stock?: number | null;
  category_id?: number | null;
}

interface Category {
  id: number;
  name: string;
}

interface CartItem {
  productId: number;
  name: string;
  price: number;
  quantity: number;
  notes?: string;
}

interface SavedOrder {
  id: number;
  monthly_number?: number;
  reference: string;
  total: number | string;
  items_count?: number;
  created_at: string;
}

/* ── Helpers ──────────────────────────────────────────────── */

const fmt = (n: number) =>
  new Intl.NumberFormat("es-GT", {
    style: "currency",
    currency: "GTQ",
    minimumFractionDigits: 2,
  }).format(n);

const toNum = (v: number | string | undefined | null): number =>
  typeof v === "string" ? parseFloat(v) || 0 : (v ?? 0);

/* ── Inline SVG icons ─────────────────────────────────────── */

function CartIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
    </svg>
  );
}

function ListIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" />
      <line x1="8" y1="18" x2="21" y2="18" />
      <line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" />
      <line x1="3" y1="18" x2="3.01" y2="18" />
    </svg>
  );
}

function AdminIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function ReorderIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <line x1="3" y1="9" x2="21" y2="9" /><line x1="3" y1="15" x2="21" y2="15" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

function BackIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function PrintIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 6 2 18 2 18 9" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function EmptyTicketIcon() {
  return (
    <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" /><line x1="8" y1="17" x2="16" y2="17" />
      <line x1="8" y1="9" x2="10" y2="9" />
    </svg>
  );
}

/* ── Sortable product card (DnD reorder mode) ─────────────── */

function SortableProductCard({
  product,
  isFlashing,
}: {
  product: Product;
  isFlashing: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: product.id });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.35 : 1,
      }}
      {...attributes}
      {...listeners}
      className={`ps-product-card ps-product-card--reorder${isFlashing ? " ps-product-card--added" : ""}`}
    >
      <span className="ps-product-name">{product.name}</span>
      <span className="ps-product-price">{fmt(toNum(product.price))}</span>
      {product.stock != null && (
        <span className="ps-product-stock">Stock: {product.stock}</span>
      )}
    </div>
  );
}

/* ── Regular product card ─────────────────────────────────── */

function ProductCard({
  product,
  onAdd,
  isFlashing,
}: {
  product: Product;
  onAdd: (p: Product) => void;
  isFlashing: boolean;
}) {
  return (
    <div
      className={`ps-product-card${isFlashing ? " ps-product-card--added" : ""}`}
      onClick={() => onAdd(product)}
    >
      <span className="ps-product-name">{product.name}</span>
      <span className="ps-product-price">{fmt(toNum(product.price))}</span>
      {product.stock != null && (
        <span className="ps-product-stock">Stock: {product.stock}</span>
      )}
      <div className="ps-product-add-badge" aria-hidden="true">+</div>
    </div>
  );
}

/* ── Main component ───────────────────────────────────────── */

interface Props {
  role: string;
  onGoToAdmin: () => void;
  onLogout: () => void;
}

type Screen = "pos" | "orders" | "completed";

export default function PosScreen({ role, onGoToAdmin, onLogout }: Props) {
  const { show } = useToast();
  const mountedRef = useRef(true);

  /* Products / categories */
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingProds, setLoadingProds] = useState(true);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [selectedCat, setSelectedCat] = useState<number | null>(null);

  /* Cart */
  const [cart, setCart] = useState<CartItem[]>([]);
  const [currentOrderId, setCurrentOrderId] = useState<number | null>(null);
  const [currentOrderMonthlyNum, setCurrentOrderMonthlyNum] = useState<number | null>(null);
  const [orderRef, setOrderRef] = useState("");
  const [orderNotes, setOrderNotes] = useState<string>("");
  const [editingItemNotesId, setEditingItemNotesId] = useState<number | null>(null);

  /* Screen routing */
  const [screen, setScreen] = useState<Screen>("pos");
  const [completedTotal, setCompletedTotal] = useState(0);
  const [completedRef, setCompletedRef] = useState("");
  const [completedSaleId, setCompletedSaleId] = useState<number | null>(null);

  /* Print */
  const [printLoading, setPrintLoading] = useState(false);

  /* Orders list */
  const [orders, setOrders] = useState<SavedOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderToCancel, setOrderToCancel] = useState<SavedOrder | null>(null);
  const [canceling, setCanceling] = useState(false);

  /* Animations */
  const [flashId, setFlashId] = useState<number | null>(null);

  /* DnD reorder */
  const [reorderMode, setReorderMode] = useState(false);
  const [activeDragId, setActiveDragId] = useState<number | null>(null);

  /* Pull-to-refresh on product grid */
  const { containerRef: gridRef, pulling: gridPulling, progress: pullProgress } =
    usePullToRefresh(
      () => { void loadProducts(); void loadCategories(); },
      { enabled: !reorderMode },
    );

  /* Qty editing BottomSheet */
  const [qtyItem, setQtyItem] = useState<CartItem | null>(null);
  const [qtyValue, setQtyValue] = useState("1");
  const [showQtySheet, setShowQtySheet] = useState(false);

  /* Pay BottomSheet */
  const [showPaySheet, setShowPaySheet]       = useState(false);
  const [payLoading, setPayLoading]           = useState(false);
  const [payNoTipLoading, setPayNoTipLoading] = useState(false);

  /* Save / ref BottomSheet */
  const [showRefSheet, setShowRefSheet] = useState(false);
  const [pendingRef, setPendingRef] = useState("");
  const [saveLoading, setSaveLoading] = useState(false);

  /* Split bill sheet */
  const [showSplitSheet, setShowSplitSheet] = useState(false);

  const sensors = useSensors(
    // Mouse: empieza al mover 8px
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    // Touch: espera 150ms con dedo quieto (±12px) antes de activar drag
    // delay bajo = responde rápido; tolerance alta = no cancela si el dedo tiembla
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 12 } }),
  );

  /* ── Data loading ─────────────────────────────────────── */

  const loadProducts = useCallback(async () => {
    try {
      const data = await apiRequest("/products") as Product[];
      if (mountedRef.current) setProducts(data ?? []);
    } catch {
      if (mountedRef.current) show("Error cargando productos", { type: "error" });
    } finally {
      if (mountedRef.current) setLoadingProds(false);
    }
  }, [show]);

  const loadCategories = useCallback(async () => {
    try {
      const data = await apiRequest("/categories") as Category[];
      if (mountedRef.current) setCategories(data ?? []);
    } catch {
      /* non-critical */
    }
  }, []);

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true);
    try {
      const data = await apiRequest("/orders?status=pending") as SavedOrder[];
      if (mountedRef.current) setOrders(data ?? []);
    } catch {
      if (mountedRef.current) show("Error cargando órdenes", { type: "error" });
    } finally {
      if (mountedRef.current) setLoadingOrders(false);
    }
  }, [show]);

  useEffect(() => {
    mountedRef.current = true;
    void loadProducts();
    void loadCategories();
    return () => { mountedRef.current = false; };
  }, [loadProducts, loadCategories]);

  useEffect(() => {
    if (screen === "orders") void loadOrders();
  }, [screen, loadOrders]);

  /* ── Filtered products ─────────────────────────────────── */

  const filteredProducts = useMemo(() => {
    let list = products;
    if (selectedCat !== null) list = list.filter(p => p.category_id === selectedCat);
    const q = deferredSearch.trim().toLowerCase();
    if (q) list = list.filter(p => p.name.toLowerCase().includes(q));
    return list;
  }, [products, selectedCat, deferredSearch]);

  /* ── Cart ──────────────────────────────────────────────── */

  const cartTotal = useMemo(
    () => cart.reduce((s, i) => s + i.price * i.quantity, 0),
    [cart],
  );

  const addToCart = (product: Product) => {
    const price = toNum(product.price);
    setCart(prev => {
      const existing = prev.find(i => i.productId === product.id);
      if (existing) {
        return prev.map(i =>
          i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [...prev, { productId: product.id, name: product.name, price, quantity: 1 }];
    });
    setFlashId(product.id);
    navigator.vibrate?.(10);
    setTimeout(() => setFlashId(null), 400);
  };

  const increaseQty = (productId: number) =>
    setCart(prev =>
      prev.map(i => i.productId === productId ? { ...i, quantity: i.quantity + 1 } : i),
    );

  const decreaseQty = (productId: number) =>
    setCart(prev => {
      const item = prev.find(i => i.productId === productId);
      if (!item) return prev;
      if (item.quantity <= 1) return prev.filter(i => i.productId !== productId);
      return prev.map(i =>
        i.productId === productId ? { ...i, quantity: i.quantity - 1 } : i,
      );
    });

  const removeItem = (productId: number) => {
    const removed = cart.find(i => i.productId === productId);
    setCart(prev => prev.filter(i => i.productId !== productId));
    if (removed) {
      show(`"${removed.name}" eliminado`, {
        type: "info",
        action: {
          label: "Deshacer",
          onClick: () => setCart(prev => {
            if (prev.some(i => i.productId === productId)) return prev;
            return [...prev, removed];
          }),
        },
      });
    }
  };

  const setItemQty = (productId: number, qty: number) => {
    if (qty <= 0) {
      setCart(prev => prev.filter(i => i.productId !== productId));
      return;
    }
    setCart(prev =>
      prev.map(i => i.productId === productId ? { ...i, quantity: qty } : i),
    );
  };

  const setItemNotes = (productId: number, notes: string) => {
    setCart(prev =>
      prev.map(i =>
        i.productId === productId ? { ...i, notes: notes || undefined } : i
      )
    );
  };

  /* ── Order actions ────────────────────────────────────── */

  const handleSaveOrder = async () => {
    if (cart.length === 0) { show("El carrito está vacío", { type: "warning" }); return; }
    setSaveLoading(true);
    try {
      const body = {
        reference: pendingRef || orderRef || undefined,
        items: cart.map(i => ({ product_id: i.productId, quantity: i.quantity, price: i.price, notes: i.notes || null })),
        total: cartTotal,
        order_id: currentOrderId ?? undefined,
        notes: orderNotes || null,
      };
      const saved = await apiRequest(
        currentOrderId ? `/orders/${currentOrderId}` : "/orders",
        { method: currentOrderId ? "PUT" : "POST", body: JSON.stringify(body) },
      ) as { id: number; monthly_number?: number; reference: string };

      if (mountedRef.current) {
        setCurrentOrderId(saved.id);
        setCurrentOrderMonthlyNum(saved.monthly_number ?? null);
        setOrderRef(saved.reference ?? "");
        setPendingRef("");
        setShowRefSheet(false);
        show(`Orden "${saved.reference}" guardada`, { type: "success" });
      }
    } catch (err: unknown) {
      if (mountedRef.current) {
        show(err instanceof Error ? err.message : "Error al guardar", { type: "error" });
      }
    } finally {
      if (mountedRef.current) setSaveLoading(false);
    }
  };

  const handleNewOrder = () => {
    setCart([]);
    setOrderNotes("");
    setEditingItemNotesId(null);
    setCurrentOrderId(null);
    setCurrentOrderMonthlyNum(null);
    setOrderRef("");
    setPendingRef("");
    setScreen("pos");
  };

  const loadOrder = (order: SavedOrder) => {
    void apiRequest(`/orders/${order.id}`).then((detail: unknown) => {
      const d = detail as { items?: Array<{ product_id: number; product_name?: string; name?: string; price: number | string; quantity: number; notes?: string }>; notes?: string };
      const items: CartItem[] = (d.items ?? []).map(i => ({
        productId: i.product_id,
        name: i.product_name ?? i.name ?? "Producto",
        price: toNum(i.price),
        quantity: i.quantity,
        notes: i.notes || undefined,
      }));
      if (mountedRef.current) {
        setCart(items);
        setOrderNotes(d.notes || "");
        setCurrentOrderId(order.id);
        setCurrentOrderMonthlyNum(order.monthly_number ?? null);
        setOrderRef(order.reference ?? "");
        setScreen("pos");
      }
    }).catch(() => {
      show("Error cargando orden", { type: "error" });
    });
  };

  const handlePay = async ({ noTip = false }: { noTip?: boolean } = {}) => {
    if (cart.length === 0) return;
    noTip ? setPayNoTipLoading(true) : setPayLoading(true);
    try {
      const body: Record<string, unknown> = {
        items: cart.map(i => ({ product_id: i.productId, quantity: i.quantity, price: i.price, notes: i.notes || null })),
        total: cartTotal,
        order_id: currentOrderId ?? undefined,
        reference: orderRef || undefined,
        notes: orderNotes || null,
      };
      // "Cobrar sin propina" envía explícitamente tip_amount=0 y tip_percentage=0
      if (noTip) {
        body.tip_amount     = 0;
        body.tip_percentage = 0;
      }
      const result = await apiRequest("/sales", { method: "POST", body: JSON.stringify(body) }) as { id?: number };

      if (mountedRef.current) {
        setCompletedTotal(cartTotal);
        setCompletedRef(orderRef || "Venta");
        setCompletedSaleId(result?.id ?? null);
        setCart([]);
        setOrderNotes("");
        setEditingItemNotesId(null);
        setCurrentOrderId(null);
        setOrderRef("");
        setShowPaySheet(false);
        navigator.vibrate?.([20, 60, 20, 60, 40]);
        setScreen("completed");
      }
    } catch (err: unknown) {
      if (mountedRef.current) {
        show(err instanceof Error ? err.message : "Error al cobrar", { type: "error" });
      }
    } finally {
      if (mountedRef.current) {
        setPayLoading(false);
        setPayNoTipLoading(false);
      }
    }
  };

  const handlePrint = async () => {
    setPrintLoading(true);
    try {
      await apiRequest("/print/receipt", {
        method: "POST",
        body: JSON.stringify({ sale_id: completedSaleId }),
        timeoutMs: 10_000,
      });
      if (mountedRef.current) show("Ticket enviado a la impresora", { type: "success" });
    } catch {
      if (mountedRef.current) show("Impresora no disponible — revisa configuración", { type: "error" });
    } finally {
      if (mountedRef.current) setPrintLoading(false);
    }
  };

  const sendKitchenTicket = async (orderId: number, targets: ('kitchen' | 'bar')[]) => {
    setPrintLoading(true);
    try {
      const response = await apiRequest("/print/kitchen-ticket", {
        method: "POST",
        body: JSON.stringify({ saleId: orderId, targets }),
        timeoutMs: 5_000,
      }) as { success?: boolean; message?: string };

      if (response?.success) {
        const label = targets.length === 2 ? "Ticket enviado a cocina y barra"
          : targets[0] === "kitchen"       ? "Ticket enviado a cocina"
          :                                  "Ticket enviado a barra";
        show(label, { type: "success" });
      } else {
        throw new Error(response?.message || "Error desconocido");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "No se pudo enviar el ticket";
      if (mountedRef.current) show(msg, { type: "error" });
    } finally {
      if (mountedRef.current) setPrintLoading(false);
    }
  };

  const cancelOrder = async () => {
    if (!orderToCancel) return;
    try {
      setCanceling(true);
      await apiRequest(`/sales/${orderToCancel.id}/cancel`, { method: "POST" });
      setOrderToCancel(null);
      await loadOrders();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error cancelando orden";
      if (mountedRef.current) show(msg, { type: "error" });
    } finally {
      if (mountedRef.current) setCanceling(false);
    }
  };

  /* ── DnD ──────────────────────────────────────────────── */

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setProducts(prev => {
        const oldIdx = prev.findIndex(p => p.id === active.id);
        const newIdx = prev.findIndex(p => p.id === over.id);
        return arrayMove(prev, oldIdx, newIdx);
      });
    }
  };

  /* ── Role check ───────────────────────────────────────── */
  const canAdmin = role === "admin" || role === "supervisor";

  /* ============================================================
     SCREEN: Completed sale
  ============================================================ */
  if (screen === "completed") {
    return (
      <div className="ps-completed">
        <div className="ps-completed-check">
          <CheckIcon />
        </div>
        <h1 className="ps-completed-title">¡Cobrado!</h1>
        <p className="ps-completed-amount">{fmt(completedTotal)}</p>
        {completedRef && <p className="ps-completed-ref">{completedRef}</p>}
        <Button variant="primary" size="xl" onClick={handleNewOrder}>
          Nueva venta
        </Button>
        {completedSaleId != null && (
          <Button
            variant="secondary"
            size="lg"
            loading={printLoading}
            onClick={() => void handlePrint()}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <PrintIcon /><span>Imprimir ticket</span>
            </span>
          </Button>
        )}
        <Button variant="ghost" size="md" onClick={() => { handleNewOrder(); setScreen("orders"); }}>
          Ver órdenes guardadas
        </Button>
      </div>
    );
  }

  /* ============================================================
     SCREEN: Orders list
  ============================================================ */
  if (screen === "orders") {
    return (
      <>
      <div className="ps-orders-overlay">
        <div className="ps-orders-header">
          <button className="ps-icon-btn" onClick={() => setScreen("pos")} aria-label="Volver al POS">
            <BackIcon />
          </button>
          <h1 className="ps-orders-title">Órdenes guardadas</h1>
          <Button variant="primary" size="md" onClick={handleNewOrder}>
            + Nueva venta
          </Button>
        </div>

        {loadingOrders ? (
          <div className="ps-center"><Spinner size="lg" /></div>
        ) : orders.length === 0 ? (
          <div className="ps-center" style={{ flexDirection: "column", gap: 12 }}>
            <span style={{ fontSize: 48, lineHeight: 1 }}>📋</span>
            <p style={{ fontWeight: 700, color: "var(--text-3)" }}>No hay órdenes guardadas</p>
          </div>
        ) : (
          <div className="ps-orders-list">
            {orders.map(order => (
              <div key={order.id} className="ps-order-card">
                <div className="ps-order-info" onClick={() => loadOrder(order)}>
                  <div className="ps-order-ref">{order.reference || `Orden #${order.monthly_number ?? order.id}`}</div>
                  <div className="ps-order-meta">
                    {order.items_count != null ? `${order.items_count} ítems · ` : ""}
                    {new Date(order.created_at).toLocaleString("es-GT", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                  <button
                    onClick={(e) => { e.stopPropagation(); void sendKitchenTicket(order.id, ['kitchen']); }}
                    title="Enviar solo cocina"
                    disabled={printLoading}
                    style={{
                      padding: "5px 7px",
                      background: "#16a34a",
                      color: "white",
                      border: "none",
                      borderRadius: 4,
                      fontSize: 13,
                      cursor: printLoading ? "not-allowed" : "pointer",
                      opacity: printLoading ? 0.6 : 1,
                    }}
                  >
                    🍳
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); void sendKitchenTicket(order.id, ['bar']); }}
                    title="Enviar solo barra"
                    disabled={printLoading}
                    style={{
                      padding: "5px 7px",
                      background: "#2563eb",
                      color: "white",
                      border: "none",
                      borderRadius: 4,
                      fontSize: 13,
                      cursor: printLoading ? "not-allowed" : "pointer",
                      opacity: printLoading ? 0.6 : 1,
                    }}
                  >
                    🥤
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); void sendKitchenTicket(order.id, ['kitchen', 'bar']); }}
                    title="Enviar a cocina y barra"
                    disabled={printLoading}
                    style={{
                      padding: "5px 7px",
                      background: "#f59e0b",
                      color: "white",
                      border: "none",
                      borderRadius: 4,
                      fontSize: 13,
                      cursor: printLoading ? "not-allowed" : "pointer",
                      opacity: printLoading ? 0.6 : 1,
                    }}
                  >
                    📋
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setOrderToCancel(order);
                    }}
                    title="Cancelar orden"
                    style={{
                      padding: "6px 8px",
                      background: "#ef4444",
                      color: "white",
                      border: "none",
                      borderRadius: 4,
                      fontSize: 14,
                      cursor: "pointer",
                    }}
                  >
                    🗑
                  </button>
                  <span className="ps-order-total">{fmt(toNum(order.total))}</span>
                  <span className="ps-order-chevron"><ChevronRightIcon /></span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {orderToCancel && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000,
        }}>
          <div style={{
            background: "var(--surface-1, #fff)", borderRadius: 12, padding: "28px 24px",
            maxWidth: 340, width: "90%", boxShadow: "0 8px 32px rgba(0,0,0,0.25)",
          }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Cancelar orden</h2>
            <p style={{ margin: "12px 0 24px", color: "var(--text-2, #555)" }}>
              ¿Deseas cancelar <strong>{orderToCancel.reference || `Orden #${orderToCancel.monthly_number ?? orderToCancel.id}`}</strong>?
              Esta acción no se puede deshacer.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                onClick={() => setOrderToCancel(null)}
                disabled={canceling}
                style={{
                  padding: "10px 20px", borderRadius: 8, border: "1px solid #d1d5db",
                  background: "transparent", cursor: canceling ? "not-allowed" : "pointer",
                  fontWeight: 600, fontSize: 15,
                }}
              >
                Volver
              </button>
              <button
                onClick={() => void cancelOrder()}
                disabled={canceling}
                style={{
                  padding: "10px 20px", borderRadius: 8, border: "none",
                  background: "#ef4444", color: "white",
                  cursor: canceling ? "not-allowed" : "pointer",
                  fontWeight: 600, fontSize: 15, opacity: canceling ? 0.7 : 1,
                }}
              >
                {canceling ? "Cancelando..." : "Sí, cancelar"}
              </button>
            </div>
          </div>
        </div>
      )}
      </>
    );
  }

  /* ============================================================
     SCREEN: Main POS (pos)
  ============================================================ */

  const productIds = filteredProducts.map(p => p.id);

  return (
    <>
      <div className="ps-layout">

        {/* ── Sidebar ───────────────────────────────────── */}
        <aside className="ps-sidebar">
          <button
            className={`ps-sidebar-btn${screen === "pos" ? " ps-sidebar-btn--active" : ""}`}
            onClick={() => setScreen("pos")}
            aria-label="POS"
          >
            <CartIcon />
            <span>POS</span>
          </button>

          <button
            className="ps-sidebar-btn"
            onClick={() => setScreen("orders")}
            aria-label="Órdenes"
          >
            <ListIcon />
            <span>Órdenes</span>
          </button>

          <div className="ps-sidebar-spacer" />

          {canAdmin && (
            <button
              className="ps-sidebar-btn"
              onClick={onGoToAdmin}
              aria-label="Administración"
            >
              <AdminIcon />
              <span>Admin</span>
            </button>
          )}

          <button
            className="ps-sidebar-btn ps-sidebar-btn--danger"
            onClick={onLogout}
            aria-label="Cerrar sesión"
          >
            <LogoutIcon />
            <span>Salir</span>
          </button>
        </aside>

        {/* ── Products ──────────────────────────────────── */}
        <main className="ps-products">

          {/* Top bar */}
          <div className="ps-topbar">
            <div className="ps-search-wrap">
              <span className="ps-search-icon"><SearchIcon /></span>
              <input
                className="ps-search"
                placeholder="Buscar producto..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                type="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
              />
              {search && (
                <button
                  className="ps-search-clear"
                  onClick={() => setSearch("")}
                  onPointerDown={e => e.preventDefault()}
                  aria-label="Borrar búsqueda"
                >
                  <XIcon />
                </button>
              )}
            </div>
            <button
              className={`ps-topbar-btn${reorderMode ? " ps-topbar-btn--active" : ""}`}
              onClick={() => setReorderMode(p => !p)}
              aria-label={reorderMode ? "Salir del modo reordenar" : "Reordenar productos"}
            >
              <ReorderIcon />
              <span>Orden</span>
            </button>
          </div>

          {/* Reorder mode banner */}
          {reorderMode && (
            <div className="ps-reorder-bar">
              <span className="ps-reorder-text">Arrastra los productos para reordenar</span>
              <button className="ps-reorder-done" onClick={() => setReorderMode(false)}>
                Listo
              </button>
            </div>
          )}

          {/* Category chips */}
          <div className="ps-cats" role="list">
            <button
              className={`ps-cat-chip${selectedCat === null ? " ps-cat-chip--active" : ""}`}
              onClick={() => setSelectedCat(null)}
              role="listitem"
            >
              Todas
            </button>
            {categories.map(cat => (
              <button
                key={cat.id}
                className={`ps-cat-chip${selectedCat === cat.id ? " ps-cat-chip--active" : ""}`}
                onClick={() => setSelectedCat(selectedCat === cat.id ? null : cat.id)}
                role="listitem"
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Product grid */}
          <div className={`ps-grid-wrap${reorderMode ? " ps-grid-wrap--reorder" : ""}`} ref={gridRef}>
            {/* Pull-to-refresh indicator */}
            {gridPulling && (
              <div className="ps-ptr-indicator" style={{ "--ptr-progress": pullProgress } as React.CSSProperties}>
                <Spinner size="sm" />
                <span>{pullProgress >= 1 ? "Soltar para actualizar" : "Desliza para actualizar"}</span>
              </div>
            )}
            {loadingProds ? (
              <div className="ps-skeleton-grid">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="ps-product-skeleton" />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="ps-no-results">
                <p>Sin resultados</p>
                {search && <p>Intenta con otro término de búsqueda</p>}
              </div>
            ) : reorderMode ? (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragStart={e => setActiveDragId(Number(e.active.id))}
                onDragEnd={handleDragEnd}
                onDragCancel={() => setActiveDragId(null)}
              >
                <SortableContext items={productIds} strategy={rectSortingStrategy}>
                  <div className="ps-grid">
                    {filteredProducts.map(product => (
                      <SortableProductCard
                        key={product.id}
                        product={product}
                        isFlashing={flashId === product.id}
                      />
                    ))}
                  </div>
                </SortableContext>
                <DragOverlay>
                  {activeDragId != null && (() => {
                    const p = products.find(x => x.id === activeDragId);
                    return p ? (
                      <div className="ps-product-card ps-product-card--dragging">
                        <span className="ps-product-name">{p.name}</span>
                        <span className="ps-product-price">{fmt(toNum(p.price))}</span>
                      </div>
                    ) : null;
                  })()}
                </DragOverlay>
              </DndContext>
            ) : (
              <div className="ps-grid">
                {filteredProducts.map(product => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onAdd={addToCart}
                    isFlashing={flashId === product.id}
                  />
                ))}
              </div>
            )}
          </div>
        </main>

        {/* ── Ticket ────────────────────────────────────── */}
        <section className="ps-ticket" aria-label="Ticket actual">

          <div className="ps-ticket-header">
            <div className="ps-ticket-label">Ticket actual</div>
            <div className="ps-ticket-ref">
              {orderRef || (currentOrderId ? `Orden #${currentOrderMonthlyNum ?? currentOrderId}` : "Nueva venta")}
            </div>
          </div>

          {cart.length === 0 ? (
            <div className="ps-ticket-empty">
              <div className="ps-ticket-empty-icon"><EmptyTicketIcon /></div>
              <p>Toca un producto para agregarlo al ticket</p>
            </div>
          ) : (
            <div className="ps-ticket-items">
              {cart.map(item => (
                <SwipeRow
                  key={item.productId}
                  actions={[{
                    label: "Eliminar",
                    icon: <TrashIcon />,
                    color: "var(--danger)",
                    onAction: () => removeItem(item.productId),
                  }]}
                >
                  <div className="ps-ticket-item">
                    <div className="ps-ticket-item-info">
                      <div className="ps-ticket-item-name">{item.name}</div>
                      <div className="ps-ticket-item-price">{fmt(item.price)} c/u</div>
                    </div>
                    <div className="ps-ticket-qty-row">
                      <button
                        className="ps-ticket-qty-btn"
                        onPointerDown={e => e.preventDefault()}
                        onClick={() => decreaseQty(item.productId)}
                        aria-label="Quitar uno"
                      >
                        −
                      </button>
                      <button
                        className="ps-ticket-qty"
                        onPointerDown={e => e.preventDefault()}
                        onClick={() => {
                          setQtyItem(item);
                          setQtyValue(String(item.quantity));
                          setShowQtySheet(true);
                        }}
                        aria-label={`Cantidad: ${item.quantity}. Toca para editar`}
                      >
                        {item.quantity}
                      </button>
                      <button
                        className="ps-ticket-qty-btn"
                        onPointerDown={e => e.preventDefault()}
                        onClick={() => increaseQty(item.productId)}
                        aria-label="Agregar uno"
                      >
                        +
                      </button>
                      <button
                        className="ps-ticket-qty-btn"
                        title={item.notes ? `Nota: ${item.notes}` : "Agregar nota"}
                        onPointerDown={e => e.preventDefault()}
                        onClick={() => setEditingItemNotesId(editingItemNotesId === item.productId ? null : item.productId)}
                        style={{
                          background: item.notes ? "#fbbf24" : "inherit",
                          color: item.notes ? "#78350f" : "inherit",
                        }}
                        aria-label="Nota del ítem"
                      >
                        📝
                      </button>
                    </div>
                    {editingItemNotesId === item.productId && (
                      <div style={{ padding: "6px 0", marginTop: 6, borderTop: "1px solid #e5e7eb" }}>
                        <input
                          type="text"
                          autoFocus
                          placeholder="Ej: sin cebolla..."
                          value={item.notes || ""}
                          onChange={(e) => setItemNotes(item.productId, e.target.value)}
                          onBlur={() => setEditingItemNotesId(null)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === "Escape") {
                              setEditingItemNotesId(null);
                            }
                          }}
                          style={{
                            width: "100%",
                            padding: "6px 8px",
                            border: "1px solid #fbbf24",
                            borderRadius: 4,
                            fontSize: 13,
                            boxSizing: "border-box",
                          }}
                        />
                      </div>
                    )}
                    {item.notes && editingItemNotesId !== item.productId && (
                      <div style={{
                        fontSize: 11,
                        color: "#78350f",
                        background: "#fef3c7",
                        padding: "2px 8px",
                        marginTop: 4,
                        borderRadius: 3,
                      }}>
                        📝 {item.notes}
                      </div>
                    )}
                  </div>
                </SwipeRow>
              ))}
            </div>
          )}

          <div className="ps-ticket-footer">
            <div style={{ padding: "8px 10px", borderBottom: "1px solid #e5e7eb", marginBottom: 8 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#4b5563", display: "block", marginBottom: 4 }}>
                📋 Nota general:
              </label>
              <textarea
                placeholder="Ej: mesa 5, alérgico..."
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                rows={2}
                style={{
                  width: "100%",
                  padding: "6px 8px",
                  border: "1px solid #d1d5db",
                  borderRadius: 4,
                  fontSize: 13,
                  fontFamily: "inherit",
                  resize: "vertical",
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div className="ps-ticket-total">
              <span className="ps-ticket-total-label">Total</span>
              <span className="ps-ticket-total-amount">{fmt(cartTotal)}</span>
            </div>

            <Button
              variant="secondary"
              size="lg"
              fullWidth
              loading={saveLoading}
              disabled={cart.length === 0}
              onClick={() => { if (cart.length > 0) setShowRefSheet(true); }}
            >
              Guardar orden
            </Button>

            <Button
              variant="secondary"
              size="lg"
              fullWidth
              disabled={cart.length === 0}
              onClick={() => { if (cart.length > 0) setShowSplitSheet(true); }}
            >
              <span style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M16 3h5v5"/><path d="M8 3H3v5"/>
                  <path d="M12 22v-8.3a4 4 0 0 0-1.172-2.872L3 3"/>
                  <path d="m15 9 6-6"/>
                </svg>
                Dividir cuenta
              </span>
            </Button>

            <Button
              variant="primary"
              size="xl"
              fullWidth
              disabled={cart.length === 0}
              onClick={() => {
                if (cart.length === 0) { navigator.vibrate?.([10, 80, 10]); return; }
                setShowPaySheet(true);
              }}
            >
              {cart.length > 0 ? `Cobrar ${fmt(cartTotal)}` : "Cobrar"}
            </Button>
          </div>
        </section>
      </div>

      {/* ── Qty edit BottomSheet ──────────────────────── */}
      <BottomSheet
        open={showQtySheet}
        onClose={() => setShowQtySheet(false)}
        height="auto"
        title={qtyItem ? `Cantidad — ${qtyItem.name}` : "Cantidad"}
      >
        <div style={{ padding: "0 16px 24px" }}>
          <NumKeypad
            value={qtyValue}
            onChange={setQtyValue}
            showConfirm
            onConfirm={() => {
              if (qtyItem) setItemQty(qtyItem.productId, parseInt(qtyValue, 10) || 1);
              setShowQtySheet(false);
            }}
            displayLabel="Ingresa la cantidad"
          />
        </div>
      </BottomSheet>

      {/* ── Pay BottomSheet ───────────────────────────── */}
      <BottomSheet
        open={showPaySheet}
        onClose={() => !payLoading && !payNoTipLoading && setShowPaySheet(false)}
        height="auto"
        title="Confirmar cobro"
        draggable={!payLoading && !payNoTipLoading}
      >
        <div style={{ padding: "0 20px 32px", display: "flex", flexDirection: "column", gap: 12 }}>

          {/* Total */}
          <div style={{ textAlign: "center", paddingBottom: 4 }}>
            <p className="ps-pay-total-label">Total a cobrar</p>
            <p className="ps-pay-total-amount">{fmt(cartTotal)}</p>
          </div>

          {/* Confirmar cobro (flujo normal) */}
          <Button
            variant="primary"
            size="xl"
            fullWidth
            loading={payLoading}
            disabled={payNoTipLoading}
            onClick={() => void handlePay()}
          >
            Confirmar cobro
          </Button>

          {/* Divisor */}
          <div style={{
            display: "flex", alignItems: "center", gap: 10,
            fontSize: 12, color: "var(--text-3)", fontWeight: 600,
          }}>
            <div style={{ flex: 1, height: 1, background: "var(--border)" }} />
            <span>o bien</span>
            <div style={{ flex: 1, height: 1, background: "var(--border)" }} />
          </div>

          {/* Cobrar sin propina */}
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            loading={payNoTipLoading}
            disabled={payLoading}
            onClick={() => void handlePay({ noTip: true })}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <line x1="5" y1="12" x2="19" y2="12"/>
                <line x1="5" y1="5" x2="19" y2="19" strokeOpacity=".4"/>
              </svg>
              Cobrar sin propina
            </span>
          </Button>

          {/* Cancelar */}
          <Button
            variant="ghost"
            size="md"
            fullWidth
            disabled={payLoading || payNoTipLoading}
            onClick={() => setShowPaySheet(false)}
          >
            Cancelar
          </Button>
        </div>
      </BottomSheet>

      {/* ── Split bill sheet ─────────────────────────── */}
      <SplitBillSheet
        open={showSplitSheet}
        onClose={() => setShowSplitSheet(false)}
        cart={cart}
        cartTotal={cartTotal}
        orderRef={orderRef}
        currentOrderId={currentOrderId}
        onAllPaid={(saleId) => {
          setCompletedSaleId(saleId);
          setCompletedTotal(cartTotal);
          setCompletedRef(orderRef);
          setCart([]);
          setCurrentOrderId(null);
          setOrderRef("");
          setShowSplitSheet(false);
          setScreen("completed");
        }}
      />

      {/* ── Save / ref BottomSheet ────────────────────── */}
      <BottomSheet
        open={showRefSheet}
        onClose={() => !saveLoading && setShowRefSheet(false)}
        height="auto"
        title="Guardar orden"
        draggable={!saveLoading}
      >
        <div style={{ padding: "0 20px 32px", display: "flex", flexDirection: "column", gap: 14 }}>
          <input
            className="ps-ref-input"
            placeholder="Referencia — mesa, cliente... (opcional)"
            value={pendingRef}
            onChange={e => setPendingRef(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") void handleSaveOrder(); }}
            autoComplete="off"
          />
          <Button
            variant="primary"
            size="lg"
            fullWidth
            loading={saveLoading}
            onClick={() => void handleSaveOrder()}
          >
            Guardar
          </Button>
        </div>
      </BottomSheet>
    </>
  );
}
