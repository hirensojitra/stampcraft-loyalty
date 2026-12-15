import { handle, json } from "@/lib/http";
import { getCustomerSession } from "@/lib/auth";
import { buildCustomerView } from "@/lib/customer-view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ slug: string }> }) => {
  const { slug } = await ctx.params;
  const session = await getCustomerSession();
  return json(await buildCustomerView(slug, session));
});
