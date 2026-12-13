import type { Config } from "@netlify/functions";
import { retryPendingRefunds } from "../../src/lib/refunds";

/**
 * Netlify Scheduled Function: every 10 minutes, retry Whop refunds that couldn't go
 * through yet (Whop only refunds from settled funds) and message people when they do.
 */
const retryRefunds = async () => {
  const result = await retryPendingRefunds();
  console.log("retry-refunds", result);
  return new Response(JSON.stringify(result), { headers: { "content-type": "application/json" } });
};

export default retryRefunds;

export const config: Config = { schedule: "*/10 * * * *" };
