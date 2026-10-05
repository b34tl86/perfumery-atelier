const { neon } = require("@neondatabase/serverless");
require("dotenv").config({ path: ".env.local" });
const sql = neon(process.env.DATABASE_URL);
async function run() {
  const all = await sql`SELECT count(*) FROM ingredients`;
  const notDeleted = await sql`SELECT count(*) FROM ingredients WHERE deleted_at IS NULL`;
  const owned = await sql`SELECT count(*) FROM ingredients WHERE deleted_at IS NULL AND owned = true`;
  console.log("Total:", all[0].count);
  console.log("Not deleted:", notDeleted[0].count);
  console.log("Owned:", owned[0].count);
}
run();
