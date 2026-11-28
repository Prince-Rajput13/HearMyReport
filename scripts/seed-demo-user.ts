import { ensureDemoUser } from "../src/db/ensure-demo-user";

async function main() {
  await ensureDemoUser();
  console.log("✓ Demo user anchor verified in database");
  process.exit(0);
}

main().catch((err) => {
  console.warn("Could not seed demo user:", err);
  process.exit(0);
});
