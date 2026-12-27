/** Stands in for the hosted schedule on a computer: runs the job every minute. */
const url = process.env.APP_URL ?? "http://localhost:3000";
const secret = process.env.JOBS_SECRET;
if (!secret) throw new Error("JOBS_SECRET is missing. See docs/SETUP.md.");

async function run() {
  try {
    const response = await fetch(`${url}/api/jobs/run`, { method: "POST", headers: { authorization: `Bearer ${secret}` } });
    console.log(new Date().toLocaleTimeString(), response.status, await response.text());
  } catch (error) {
    console.log(new Date().toLocaleTimeString(), "The app is not running:", error.cause?.code ?? error.message);
  }
}
await run();
setInterval(run, 60_000);
