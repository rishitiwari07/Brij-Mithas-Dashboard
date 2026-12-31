// Restaurant Dashboard — resource-specific TTL policy matrix.
// Values are engineering starting points; tune with real traffic/freshness.
export const RD_TTL = {
  /** Dashboard summary (fast-changing, event-invalidated too). */
  dashboardSummary: 20,
  /** Order lists/details (VERY short; correctness first). */
  orderList: 10,
  orderDetail: 10,
  /** Product catalog lists. */
  productCatalog: 90,
  /** Menu categories. */
  categories: 300,
  /** Restaurant settings. */
  settings: 180,
  /** Staff directory read models. */
  staff: 45,
  /** Reporting aggregates. */
  analytics: 60,
  /** Static configuration. */
  staticConfig: 600,
} as const;
