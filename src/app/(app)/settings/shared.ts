export interface ProfileSettings {
  name: string;
  contact_email: string;
  contact_phone: string;
  address: string;
  website: string;
}

export interface WorkspaceSettings {
  timezone: string;
  currency: string;
  order_prefix: string;
  language: string;
}

import {
  DEFAULT_ORDER_NOTIFICATION_MODE,
  type OrderNotificationMode,
} from "@/lib/order-alerts/types";

export interface NotificationSettings {
  new_orders: boolean;
  low_stock: boolean;
  support_replies: boolean;
  weekly_report: boolean;
  /**
   * How new orders alert this restaurant: "ring" (sound only) or "ring_voice"
   * (sound + spoken announcement). Stored inside the existing notifications
   * jsonb, so no schema change and unknown/absent values read as "ring".
   */
  order_notification_mode: OrderNotificationMode;
}

export interface RestaurantSettingsData {
  profile: ProfileSettings;
  workspace: WorkspaceSettings;
  notifications: NotificationSettings;
}

export interface MemberIdentity {
  full_name: string;
  email: string;
  mobile: string;
  role: string;
  restaurant_id: string | null;
}

export const DEFAULT_SETTINGS: RestaurantSettingsData = {
  profile: { name: "", contact_email: "", contact_phone: "", address: "", website: "" },
  workspace: { timezone: "Asia/Kolkata", currency: "INR", order_prefix: "ORD", language: "en" },
  notifications: {
    new_orders: true,
    low_stock: true,
    support_replies: true,
    weekly_report: false,
    order_notification_mode: DEFAULT_ORDER_NOTIFICATION_MODE,
  },
};
