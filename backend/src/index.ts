import { connectRouter, processConnect } from "./routes/customerConnect";
import {managePool} from './routes/managePool';
import { adminAccess } from './middleware/adminAccess';
import path from "node:path";
import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import { UPLOADS_DIR } from "./config/paths";
import { query } from "./db";
import { ensureDbReady } from "./db/init";
import { authRouter } from "./routes/auth";
import { aboutCmsRouter } from "./routes/aboutCms";
import { adminOpsRouter } from "./routes/adminOps";
import { banquetCmsRouter } from "./routes/banquetCms";
import { bookingEngineRouter } from "./routes/bookingEngine";
import { bookNowRouter } from "./routes/bookNow";
import { bookingsRouter } from "./routes/bookings";
import { cafeCmsRouter } from "./routes/cafeCms";
import { cmsRouter } from "./routes/cms";
import { coworkingCmsRouter } from "./routes/coworkingCms";
import { facilitiesRouter } from "./routes/facilities";
import { financeRouter } from "./routes/finance";
import { homeCmsRouter } from "./routes/homeCms";
import { poolRouter } from "./routes/pool";
import { staffRouter } from "./routes/staff";
import { eventRouter } from "./routes/eventBoard";
import { tvRouter } from "./routes/tv";
import { turfAdminRouter } from "./routes/turfAdmin";

const envFile = process.env.APP_ENV === "test" ? ".env.test" : ".env";
dotenv.config({ path: path.resolve(process.cwd(), envFile) });

const app = express();
const port = Number(process.env.PORT || 4000);

const configuredOrigins = String(process.env.CORS_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (
        configuredOrigins.includes("*") ||
        configuredOrigins.includes(origin) ||
        origin === "http://localhost:3000" ||
        origin === "http://127.0.0.1:3000"
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(
  express.json({
    limit: "80mb",
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);

app.use("/api", async (_req, _res, next) => {
  try {
    await ensureDbReady();
  } catch (err) {
    console.error("ensureDbReady error:", err);
  }
  next();
});

app.use("/uploads", express.static(UPLOADS_DIR));

app.get("/api/health", async (_req, res) => {
  try {
    const dbCheck = await query<{ db_name: string }>("SELECT current_database() AS db_name");
    res.json({ ok: true, database: dbCheck.rows[0]?.db_name });
  } catch (err) {
    console.error("Health check failed:", err);
    res.status(500).json({ ok: false, error: "Database connection failed" });
  }
});

app.use("/api", adminAccess);
app.use("/api/auth", authRouter);
app.use("/api", eventRouter);
app.use("/api", homeCmsRouter);
app.use("/api", cafeCmsRouter);
app.use("/api", aboutCmsRouter);
app.use("/api", adminOpsRouter);
app.use("/api", bookingEngineRouter);
app.use("/api", bookNowRouter);
app.use("/api", turfAdminRouter);
app.use("/api", coworkingCmsRouter);
app.use("/api", banquetCmsRouter);
app.use("/api", cmsRouter);
app.use("/api", facilitiesRouter);
app.use("/api", staffRouter);
app.use("/api", financeRouter);
app.use("/api", bookingsRouter);
app.use("/api",managePool);
app.use("/api", poolRouter);
app.use("/api", tvRouter);
app.use("/api", connectRouter);

const entryPath = process.argv[1] ? path.resolve(process.argv[1]).toLowerCase() : "";
const isMainEntry =
  entryPath.endsWith(`${path.sep}index.ts`) ||
  entryPath.endsWith(`${path.sep}index.js`) ||
  (typeof require !== "undefined" && require.main === module);

if (isMainEntry) {
  let connectBusy=false;
  setInterval(()=>{if(connectBusy)return;connectBusy=true;processConnect().catch(e=>console.error("Customer Connect worker",e.message)).finally(()=>{connectBusy=false})},15000).unref();
  app.listen(port, () => {
    console.log(`Porunai backend running on http://localhost:${port} (${envFile})`);
  });
}

export { app };
export default app;
