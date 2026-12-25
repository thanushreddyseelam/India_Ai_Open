import { getDb, seedCatalogIfEmpty } from "./index";

async function main() {
  console.log("Initializing Twiggy Genie database...");
  const db = await getDb();
  const result = await seedCatalogIfEmpty(db);
  console.log("Seed complete:", result);
  process.exit(0);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
