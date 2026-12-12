/** Local: `npm run db:seed` (needs DATABASE_URL, or run under `netlify dev:exec`). */
import "dotenv/config";
import { runSeed } from "./seed-run";

runSeed()
  .then((summary) => console.log(summary))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
