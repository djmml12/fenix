/* ── Format helpers ───────────────────────────────────────── */
export { fmt, toNum } from "./format";

/* ── Hooks (headless) ─────────────────────────────────────── */
export { useCatalog }  from "./useCatalog";
export { useTicket }   from "./useTicket";
export { useOrders }   from "./useOrders";
export { useCheckout } from "./useCheckout";
export { usePrinting } from "./usePrinting";

/* ── Types re-exportados para conveniencia ────────────────── */
export type { Product, Category, CartItem, SavedOrder } from "@pos/types";
