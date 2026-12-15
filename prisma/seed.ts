import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEFAULT_HOURS = {
  mon: { open: "10:00", close: "21:00", closed: false },
  tue: { open: "10:00", close: "21:00", closed: false },
  wed: { open: "10:00", close: "21:00", closed: false },
  thu: { open: "10:00", close: "21:00", closed: false },
  fri: { open: "10:00", close: "21:00", closed: false },
  sat: { open: "10:00", close: "21:30", closed: false },
  sun: { open: "11:00", close: "14:00", closed: false },
};

async function main() {
  const superHash = await bcrypt.hash("Admin@123", 12);
  await prisma.user.upsert({
    where: { phone: "9999999999" },
    update: {},
    create: {
      name: "Super Admin",
      phone: "9999999999",
      passwordHash: superHash,
      role: "SUPER_ADMIN",
    },
  });

  const shop = await prisma.shop.upsert({
    where: { slug: "khodaldham-cover-house" },
    update: {},
    create: {
      slug: "khodaldham-cover-house",
      name: "Khodaldham Cover House",
      nameGu: "ખોડલધામ કવર હાઉસ",
      tagline: "Mobile Accessories & Custom 3D Printing • Amreli",
      address: "Amreli, Gujarat",
      openingHours: DEFAULT_HOURS,
      socialLinks: {
        googleReview: "https://g.page/r/REPLACE_WITH_YOUR_REVIEW_LINK/review",
        instagram: "https://instagram.com/khodaldham_mobile",
        facebook: "",
        youtube: "",
        whatsapp: "https://wa.me/919876543210",
      },
      cooldownHours: 12,
      themeAccent: "#C84B31",
    },
  });

  const ownerHash = await bcrypt.hash("Owner@123", 12);
  await prisma.user.upsert({
    where: { phone: "9876543210" },
    update: {},
    create: {
      name: "Shop Owner",
      phone: "9876543210",
      passwordHash: ownerHash,
      role: "SHOP_OWNER",
      shopId: shop.id,
    },
  });

  const existingOffer = await prisma.offer.findFirst({
    where: { shopId: shop.id, title: "Loyalty Stamp Card" },
  });

  if (!existingOffer) {
    await prisma.offer.create({
      data: {
        shopId: shop.id,
        title: "Loyalty Stamp Card",
        titleGu: "5 વિઝિટ લોયલ્ટી કાર્ડ",
        description: "Collect a stamp on every visit. Unlock rewards at 3 and 5 stamps.",
        totalStamps: 5,
        stampIcon: "stamp",
        isActive: true,
        sortOrder: 0,
        rewards: {
          create: [
            {
              shopId: shop.id,
              stampsRequired: 3,
              rewardTitle: "50% Off on 9H Tempered Glass or 360° Lamination",
              rewardNote: "Show this card at the counter.",
            },
            {
              shopId: shop.id,
              stampsRequired: 5,
              rewardTitle: "Free Custom Name 3D Printed Keychain or Mobile Stand",
              rewardNote: "Ready in about 30 minutes.",
            },
          ],
        },
      },
    });
  }

  console.log("Seed complete.");
  console.log("  Super admin  → 9999999999 / Admin@123");
  console.log("  Shop owner   → 9876543210 / Owner@123");
  console.log("  Customer URL → /s/khodaldham-cover-house");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
