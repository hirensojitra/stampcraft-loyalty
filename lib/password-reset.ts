import "server-only";
import type { Portal, Role } from "./jwt";

/**
 * Who can reset their own password with a WhatsApp code, per login page.
 * Staff are left out on purpose: their shop owner resets staff passwords.
 */
export const SELF_RESET_ROLES: Record<Portal, Role[]> = { shop: ["SHOP_OWNER"], admin: ["SUPER_ADMIN"] };
