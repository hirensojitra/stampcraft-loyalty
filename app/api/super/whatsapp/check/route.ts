import { handle, json } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { checkWhatsApp } from "@/lib/whatsapp";

export const runtime = "nodejs";

export const POST = handle(async () => {
  await requireSuperAdmin();
  return json(await checkWhatsApp());
});
