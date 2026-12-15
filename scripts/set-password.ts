/**
 * Set a new password for a dashboard login (owner, staff or super admin).
 *
 *   npx tsx scripts/set-password.ts 9876543210
 *
 * The password is typed twice without echo, so it never appears in the shell
 * history or on screen. Also clears that number's failed sign-in counter.
 */
import readline from "node:readline";
import { Writable } from "node:stream";
import bcrypt from "bcryptjs";
import Redis from "ioredis";
import { PrismaClient } from "@prisma/client";
import { sessionCutoff } from "../lib/passwords";
import { normalizeIndianPhone } from "../lib/phone";

try {
  process.loadEnvFile?.(".env");
} catch {
  // No .env file: rely on the environment.
}

// One reader for every prompt: separate readers would each buffer stdin.
let muted = false;
const output = new Writable({
  write(chunk, _enc, cb) {
    if (!muted) process.stdout.write(chunk);
    cb();
  },
});
const rl = readline.createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY ?? false });
const lines = rl[Symbol.asyncIterator]();

async function askHidden(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  muted = true;
  const { value, done } = await lines.next();
  muted = false;
  process.stdout.write("\n");
  if (done) throw new Error("No input received.");
  return value;
}

async function main() {
  const phone = normalizeIndianPhone(process.argv[2] ?? "");
  if (!phone) {
    console.error("Usage: npx tsx scripts/set-password.ts <10-digit mobile number>");
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findUnique({ where: { phone } });
    if (!user) {
      console.error(`No dashboard user with number ${phone}.`);
      process.exit(1);
    }

    const pw = await askHidden(`New password for ${user.name} (${user.role}): `);
    if (pw.length < 8 || pw.length > 100) {
      console.error("Password must be 8 to 100 characters.");
      process.exit(1);
    }
    if ((await askHidden("Type it again: ")) !== pw) {
      console.error("Passwords do not match. Nothing changed.");
      process.exit(1);
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(pw, 12), sessionsValidAfter: sessionCutoff() },
    });
    console.log("Password updated. Existing sign-ins on other devices have ended.");

    if (process.env.REDIS_URL) {
      const redis = new Redis(process.env.REDIS_URL);
      await redis.del(`rl:login:phone:${phone}`);
      redis.disconnect();
    }
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
