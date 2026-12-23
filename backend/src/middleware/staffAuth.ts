import crypto from "node:crypto";
import { NextFunction, Request, Response } from "express";
import { query } from "../db";

export const STAFF_COOKIE_NAME = "porunai_staff_session";

const localSecret=crypto.randomBytes(32).toString("hex");
function getJwtSecret(): string {
  return (
    process.env.JWT_SECRET ||
    process.env.OTP_HMAC_SECRET ||
    process.env.SUPER_ADMIN_KEY ||
    localSecret
  );
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): Buffer {
  const padded =
    input.replace(/-/g, "+").replace(/_/g, "/") +
    "==".slice(0, (4 - (input.length % 4)) % 4);
  return Buffer.from(padded, "base64");
}

export interface StaffJwtPayload {
  sub: number;
  staff_code: string;
  username: string;
  full_name: string;
  role: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedStaff {
  id: number;
  staff_code: string;
  full_name: string;
  username: string;
  role: string;
  status: string;
  permissions_json: Record<string, boolean>;
}

export function signStaffJwt(
  staff: { id: number; staff_code: string; username: string; full_name: string; role: string },
  ttlSeconds = 60 * 60 * 12
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: StaffJwtPayload = {
    sub: staff.id,
    staff_code: staff.staff_code,
    username: staff.username,
    full_name: staff.full_name,
    role: staff.role,
    iat: now,
    exp: now + ttlSeconds,
  };
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const sig = base64UrlEncode(
    crypto.createHmac("sha256", getJwtSecret()).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${sig}`;
}

export function verifyStaffJwt(token: string): StaffJwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = base64UrlEncode(
      crypto.createHmac("sha256", getJwtSecret()).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(base64UrlDecode(body).toString("utf8")) as StaffJwtPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = decodeURIComponent(part.slice(eqIdx + 1).trim());
    if (key) out[key] = val;
  }
  return out;
}

export async function resolveAuthenticatedStaff(req: Request): Promise<AuthenticatedStaff | null> {
  const adminKey = process.env.SUPER_ADMIN_KEY;
  const headerKey = req.headers["x-admin-key"];
  if (adminKey && typeof headerKey === "string" && headerKey === adminKey) {
    return {
      id: 0,
      staff_code: "PSC-ADM-KEY",
      full_name: "Super Admin (API Key)",
      username: "superadmin.key",
      role: "Super Admin",
      status: "Active",
      permissions_json: {
        overview: true,
        activity: true,
        cms: true,
        turf: true,
        pool: true,
        cowork: true,
        banquet: true,
        cafe: true,
        passes: true,
        finance: true,
        staff: true,
      },
    };
  }

  let token: string | undefined;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.slice(7).trim();
  }
  if (!token) {
    const cookies = parseCookies(req.headers.cookie);
    token = cookies[STAFF_COOKIE_NAME];
  }
  if (!token) return null;

  const payload = verifyStaffJwt(token);
  if (!payload) return null;

  const { rows } = await query<AuthenticatedStaff>(
    `SELECT id, staff_code, full_name, username, role, status, permissions_json
     FROM staff_users
     WHERE id = $1
     LIMIT 1`,
    [payload.sub]
  ).catch(() => ({ rows: [] as AuthenticatedStaff[] }));

  const staff = rows[0];
  if (!staff || staff.status !== "Active") return null;
  return staff;
}

export function requireStaffPermission(permissionKey: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const staff = await resolveAuthenticatedStaff(req);
      if (!staff) {
        res.status(401).json({ error: "Authentication required. Please sign in as authorized staff." });
        return;
      }
      const isSuper = staff.role === "Super Admin";
      const perms = staff.permissions_json || {};
      const allowed = isSuper || perms[permissionKey] === true || (permissionKey === "cafe" && perms.cms === true);
      if (!allowed) {
        res.status(403).json({
          error: `Access denied. Missing '${permissionKey}' permission for role '${staff.role}'.`,
        });
        return;
      }
      (req as Request & { staffUser?: AuthenticatedStaff }).staffUser = staff;
      next();
    } catch (err) {
      console.error("requireStaffPermission error:", err);
      res.status(500).json({ error: "Authorization check failed." });
    }
  };
}
