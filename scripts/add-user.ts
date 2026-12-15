/**
 * Add a dashboard login (or update the name/role/shop of an existing number).
 *
 *   npx tsx scripts/add-user.ts <mobile> <super-admin|owner|staff> "<name>" [shop-slug]
 *
 * New users get a random temporary password, which is appended to
 * logins.local.txt (git-ignored) and never printed. Change it with
 * scripts/set-password.ts. Existing users keep their password.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { PrismaClient, type Role } from "@prisma/client";
import { normalizeIndianPhone } from "../lib/phone";

try {
  process.loadEnvFile?.(".env");
} catch {
  // No .env file: rely on the environment.
}

const ROLES: Record<string, Role> = { "super-admin": "SUPER_ADMIN", owner: "SHOP_OWNER", staff: "STAFF" };
const OUT = path.resolve(process.env.LOGINS_FILE || "logins.local.txt");

function usage(message: string): never {
  console.error(`${message}\nUsage: npx tsx scripts/add-user.ts <mobile> <super-admin|owner|staff> "<name>" [shop-slug]`);
  process.exit(1);
}

async function main() {
  const [rawPhone, rawRole, rawName, slug] = process.argv.slice(2);
  const phone = normalizeIndianPhone(rawPhone ?? "");
  if (!phone) usage("Enter a 10-digit Indian mobile number.");
  const role = ROLES[rawRole ?? ""];
  if (!role) usage("Role must be super-admin, owner or staff.");
  const name = (rawName ?? "").trim();
  if (name.length < 2 || name.length > 80) usage("Enter the person's name (2 to 80 characters).");
  if (role !== "SUPER_ADMIN" && !slug) usage("Owners and staff need the shop slug.");

  const prisma = new PrismaClient();
  try {
    let shopId: string | null = null;
    if (role !== "SUPER_ADMIN") {
      const shop = await prisma.shop.findUnique({ where: { slug: slug! }, select: { id: true, name: true } });
      if (!shop) usage(`No shop with slug "${slug}".`);
      shopId = shop.id;
    }

    const existing = await prisma.user.findUnique({ where: { phone } });
    if (existing) {
      await prisma.user.update({ where: { id: existing.id }, data: { name, role, shopId, isActive: true } });
      console.log(`Updated ${name} (${phone}) as ${role}. Password unchanged.`);
      return;
    }

    // 12 characters from an unambiguous alphabet, with letters, digits and a symbol.
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    const body = Array.from(crypto.randomBytes(10), (b) => alphabet[b % alphabet.length]).join("");
    const password = `${body}#${crypto.randomInt(10)}`;

    await prisma.user.create({ data: { phone, name, role, shopId, passwordHash: await bcrypt.hash(password, 12) } });
    fs.appendFileSync(OUT, `${phone}\t${role}\t${name}\t${password}\n`, { mode: 0o600 });
    console.log(`Added ${name} (${phone}) as ${role}. Temporary password saved to ${OUT}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
