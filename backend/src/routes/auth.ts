import crypto from "node:crypto";
import { Request, Response, Router } from "express";
import { query } from "../db";

export const authRouter = Router();

const OTP_SECRET = process.env.OTP_HMAC_SECRET || "porunai-dev-otp-secret";
const JWT_SECRET = process.env.JWT_SECRET || OTP_SECRET;
const SESSION_COOKIE_NAME = "porunai_session";

function normalizeIndianMobile(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  let ten = digits;
  if (digits.length === 12 && digits.startsWith("91")) {
    ten = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    ten = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(ten)) return null;
  return `+91${ten}`;
}

function hashOtp(phone: string, otp: string): string {
  return crypto.createHmac("sha256", OTP_SECRET).update(`${phone}:${otp}`).digest("hex");
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "==".slice(0, (4 - (input.length % 4)) % 4);
  return Buffer.from(padded, "base64");
}

export interface SessionJwtPayload {
  sub: string;
  phone: string;
  iat: number;
  exp: number;
}

export function signJwt(payload: { sub: string; phone: string }, ttlSeconds = 60 * 60 * 24 * 30): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: SessionJwtPayload = {
    sub: payload.sub,
    phone: payload.phone,
    iat: now,
    exp: now + ttlSeconds,
  };
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const sig = base64UrlEncode(
    crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${sig}`;
}

export function verifyJwt(token: string): SessionJwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(base64UrlDecode(body).toString("utf8")) as SessionJwtPayload;
    if (!payload?.sub || !payload?.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getAuthenticatedUserId(req: Request): string | null {
  const token = extractSessionToken(req);
  if (!token) return null;
  const payload = verifyJwt(token);
  return payload?.sub ?? null;
}

function setSessionCookie(res: Response, token: string) {
  const isProd = process.env.NODE_ENV === "production";
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 1000 * 60 * 60 * 24 * 30,
  });
}

function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
}

function renderOtpTemplate(template: string, otp: string): string {
  return template.replace(/\{\{\s*otp\s*\}\}/gi, otp);
}

async function dispatchOtp(rawPhone: string, fullNameHint = "") {
  const normalizedPhone = normalizeIndianMobile(rawPhone);
  if (!normalizedPhone) {
    return {
      status: 400 as const,
      body: { error: "Enter a valid 10-digit Indian mobile number (starting with 6–9)." },
    };
  }

  const otp = String(crypto.randomInt(100000, 999999));
  const otpHash = hashOtp(normalizedPhone, otp);

  const { rows: intRows } = await query(
    `SELECT sms_otp_enabled, whatsapp_otp_enabled, sms_otp_template, whatsapp_otp_template
     FROM integration_settings LIMIT 1`
  );
  const settings = intRows[0] || {
    sms_otp_enabled: true,
    whatsapp_otp_enabled: true,
    sms_otp_template: "Your Porunai Sports Club OTP is {{otp}}. Valid for 5 minutes.",
    whatsapp_otp_template:
      "Your Porunai Sports Club verification code is {{otp}}. Valid for 5 minutes.",
  };

  const smsEnabled = settings.sms_otp_enabled !== false;
  const waEnabled = settings.whatsapp_otp_enabled !== false;

  const channelsSent: ("sms" | "whatsapp")[] = [];
  if (smsEnabled) channelsSent.push("sms");
  if (waEnabled) channelsSent.push("whatsapp");
  if (channelsSent.length === 0) channelsSent.push("sms");

  await query(
    `INSERT INTO otp_verifications (phone, whatsapp_phone, full_name, otp_hash, channels_sent, expires_at)
     VALUES ($1, $1, $2, $3, $4::jsonb, NOW() + INTERVAL '5 minutes')`,
    [normalizedPhone, fullNameHint.trim(), otpHash, JSON.stringify(channelsSent)]
  );

  const smsBody = renderOtpTemplate(
    settings.sms_otp_template || "Your Porunai Sports Club OTP is {{otp}}. Valid for 5 minutes.",
    otp
  );
  const waBody = renderOtpTemplate(
    settings.whatsapp_otp_template ||
      "Your Porunai Sports Club verification code is {{otp}}. Valid for 5 minutes.",
    otp
  );

  let smsDispatched = false;
  if (channelsSent.includes("sms")) {
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioToken = process.env.TWILIO_AUTH_TOKEN;
    const twilioFrom = process.env.TWILIO_FROM_NUMBER;
    if (twilioSid && twilioToken && twilioFrom) {
      try {
        const params = new URLSearchParams({
          To: normalizedPhone,
          From: twilioFrom,
          Body: smsBody,
        });
        const smsRes = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
          {
            method: "POST",
            headers: {
              Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64")}`,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: params.toString(),
          }
        );
        smsDispatched = smsRes.ok;
      } catch (e) {
        console.error("[SMS OTP] dispatch failed:", e);
      }
    }
    if (!smsDispatched) {
      console.log(`[SMS OTP Dev] To: ${normalizedPhone} | Msg: "${smsBody}" | OTP: ${otp}`);
    }
  }

  let waDispatched = false;
  if (channelsSent.includes("whatsapp")) {
    const waToken = process.env.WHATSAPP_API_TOKEN;
    const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (waToken && waPhoneId) {
      try {
        const waRes = await fetch(
          `https://graph.facebook.com/v20.0/${waPhoneId}/messages`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${waToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messaging_product: "whatsapp",
              to: normalizedPhone.replace("+", ""),
              type: "text",
              text: { body: waBody },
            }),
          }
        );
        waDispatched = waRes.ok;
      } catch (e) {
        console.error("[WhatsApp OTP] dispatch failed:", e);
      }
    }
    if (!waDispatched) {
      console.log(`[WhatsApp OTP Dev] To: ${normalizedPhone} | Msg: "${waBody}" | OTP: ${otp}`);
    }
  }

  const anyLiveDispatched = smsDispatched || waDispatched;

  return {
    status: 200 as const,
    body: {
      ok: true,
      phone: normalizedPhone,
      whatsapp_phone: normalizedPhone,
      channels_sent: channelsSent,
      expires_in_seconds: 300,
      ...(process.env.NODE_ENV !== "production" && !anyLiveDispatched ? { dev_otp: otp } : {}),
    },
  };
}

async function verifyOtpAndIssueSession(
  req: Request,
  res: Response,
  rawPhone: string,
  rawOtp: string,
  fullNameHint?: string
) {
  const normalizedPhone = normalizeIndianMobile(rawPhone);
  if (!normalizedPhone) {
    res.status(400).json({ error: "Valid 10-digit Indian mobile number is required." });
    return;
  }

  const cleanOtp = String(rawOtp || "").replace(/\D/g, "");
  if (cleanOtp.length !== 6) {
    res.status(400).json({ error: "Enter all 6 OTP digits." });
    return;
  }

  const { rows } = await query(
    `SELECT * FROM otp_verifications
     WHERE (phone = $1 OR whatsapp_phone = $1) AND verified_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [normalizedPhone]
  );

  if (rows.length === 0) {
    res.status(400).json({ error: "No active OTP found. Please request a new code." });
    return;
  }

  const record = rows[0];
  if (new Date(record.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: "OTP has expired. Please request a new code." });
    return;
  }

  if (record.attempts >= 5) {
    res.status(429).json({ error: "Too many failed attempts. Request a new OTP." });
    return;
  }

  const expectedHash = hashOtp(normalizedPhone, cleanOtp);
  const match =
    record.otp_hash.length === expectedHash.length &&
    crypto.timingSafeEqual(
      Buffer.from(record.otp_hash, "hex"),
      Buffer.from(expectedHash, "hex")
    );

  if (!match) {
    const nextAttempts = record.attempts + 1;
    await query(`UPDATE otp_verifications SET attempts = $1 WHERE id = $2`, [
      nextAttempts,
      record.id,
    ]);
    res.status(401).json({
      error: "Invalid OTP code.",
      attempts_remaining: Math.max(0, 5 - nextAttempts),
    });
    return;
  }

  await query(`UPDATE otp_verifications SET verified_at = NOW() WHERE id = $1`, [record.id]);

  // Check if user already exists
  const { rows: existingRows } = await query(
    `SELECT id, full_name, phone, whatsapp_phone, email, club_handle, is_profile_complete, is_verified, created_at
     FROM users WHERE phone = $1 OR whatsapp_phone = $1 LIMIT 1`,
    [normalizedPhone]
  );

  let user;
  if (existingRows.length > 0) {
    const existing = existingRows[0];
    const nextName =
      existing.is_profile_complete || !fullNameHint?.trim()
        ? existing.full_name
        : fullNameHint.trim();
    const { rows: updated } = await query(
      `UPDATE users
       SET phone = COALESCE(phone, $1),
           whatsapp_phone = COALESCE(whatsapp_phone, $1),
           full_name = $2,
           is_verified = TRUE,
           updated_at = NOW()
       WHERE id = $3
       RETURNING id, full_name, phone, whatsapp_phone, email, club_handle, is_profile_complete, is_verified, created_at`,
      [normalizedPhone, nextName, existing.id]
    );
    user = updated[0];
  } else {
    const initialName = fullNameHint?.trim() || record.full_name?.trim() || "Porunai Member";
    const { rows: inserted } = await query(
      `INSERT INTO users (full_name, phone, whatsapp_phone, is_profile_complete, is_verified)
       VALUES ($1, $2, $2, FALSE, TRUE)
       RETURNING id, full_name, phone, whatsapp_phone, email, club_handle, is_profile_complete, is_verified, created_at`,
      [initialName, normalizedPhone]
    );
    user = inserted[0];
  }

  const isNewUser = !user.is_profile_complete || !user.club_handle;
  const token = signJwt({ sub: user.id, phone: normalizedPhone });
  setSessionCookie(res, token);

  res.json({
    ok: true,
    isNewUser,
    user,
    token,
  });
}

// Unified OTP send endpoint
authRouter.post("/send-otp", async (req, res) => {
  try {
    const { phone, whatsapp_phone, full_name } = req.body ?? {};
    const result = await dispatchOtp(String(phone || whatsapp_phone || ""), String(full_name || ""));
    res.status(result.status).json(result.body);
  } catch (err) {
    console.error("POST /api/auth/send-otp failed:", err);
    res.status(500).json({ error: "Failed to send OTP." });
  }
});

// Unified OTP verify endpoint
authRouter.post("/verify-otp", async (req, res) => {
  try {
    const { phone, whatsapp_phone, otp, full_name } = req.body ?? {};
    await verifyOtpAndIssueSession(
      req,
      res,
      String(phone || whatsapp_phone || ""),
      String(otp || ""),
      full_name ? String(full_name) : undefined
    );
  } catch (err) {
    console.error("POST /api/auth/verify-otp failed:", err);
    res.status(500).json({ error: "OTP verification failed." });
  }
});

// Backwards-compatible WhatsApp endpoints
authRouter.post("/whatsapp/send-otp", async (req, res) => {
  try {
    const { full_name, whatsapp_phone, phone } = req.body ?? {};
    const result = await dispatchOtp(String(whatsapp_phone || phone || ""), String(full_name || ""));
    res.status(result.status).json(result.body);
  } catch (err) {
    console.error("POST /api/auth/whatsapp/send-otp failed:", err);
    res.status(500).json({ error: "Failed to send WhatsApp OTP." });
  }
});

authRouter.post("/whatsapp/verify-otp", async (req, res) => {
  try {
    const { whatsapp_phone, phone, otp, full_name } = req.body ?? {};
    await verifyOtpAndIssueSession(
      req,
      res,
      String(whatsapp_phone || phone || ""),
      String(otp || ""),
      full_name ? String(full_name) : undefined
    );
  } catch (err) {
    console.error("POST /api/auth/whatsapp/verify-otp failed:", err);
    res.status(500).json({ error: "OTP verification failed." });
  }
});

// Check Club Handle availability
authRouter.get("/check-handle", async (req, res) => {
  try {
    const raw = String(req.query.handle || "").trim().toLowerCase();
    const cleaned = raw.replace(/^@/, "").replace(/[^a-z0-9._]/g, "");
    if (cleaned.length < 3 || cleaned.length > 24) {
      res.json({
        available: false,
        handle: cleaned,
        error: "Handle must be 3–24 characters (letters, numbers, . or _).",
      });
      return;
    }

    const currentUserId = getAuthenticatedUserId(req);
    const { rows } = await query(
      `SELECT id FROM users WHERE LOWER(club_handle) = LOWER($1) AND ($2::uuid IS NULL OR id != $2::uuid) LIMIT 1`,
      [cleaned, currentUserId]
    );

    res.json({
      available: rows.length === 0,
      handle: cleaned,
    });
  } catch (err) {
    console.error("GET /api/auth/check-handle failed:", err);
    res.status(500).json({ error: "Failed to check club handle." });
  }
});

// Complete first-time profile
authRouter.post("/complete-profile", async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    if (!userId) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }

    const { full_name, email, club_handle } = req.body ?? {};
    const trimmedName = String(full_name || "").trim();
    if (trimmedName.length < 2) {
      res.status(400).json({ error: "Full name is required (minimum 2 characters)." });
      return;
    }

    const cleanedHandle = String(club_handle || "")
      .trim()
      .toLowerCase()
      .replace(/^@/, "")
      .replace(/[^a-z0-9._]/g, "");

    if (cleanedHandle.length < 3 || cleanedHandle.length > 24) {
      res.status(400).json({ error: "Club handle must be 3–24 characters (letters, numbers, . or _)." });
      return;
    }

    const trimmedEmail = email ? String(email).trim() : null;
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }

    const { rows: conflict } = await query(
      `SELECT id FROM users WHERE LOWER(club_handle) = LOWER($1) AND id != $2::uuid LIMIT 1`,
      [cleanedHandle, userId]
    );
    if (conflict.length > 0) {
      res.status(409).json({ error: "That club handle is already taken. Try another." });
      return;
    }

    const { rows } = await query(
      `UPDATE users
       SET full_name = $1,
           email = $2,
           club_handle = $3,
           is_profile_complete = TRUE,
           updated_at = NOW()
       WHERE id = $4::uuid
       RETURNING id, full_name, phone, whatsapp_phone, email, club_handle, is_profile_complete, is_verified, created_at`,
      [trimmedName, trimmedEmail, cleanedHandle, userId]
    );

    if (rows.length === 0) {
      res.status(404).json({ error: "User not found." });
      return;
    }

    const user = rows[0];
    const token = signJwt({ sub: user.id, phone: user.phone || user.whatsapp_phone });
    setSessionCookie(res, token);

    res.json({ ok: true, user, token });
  } catch (err) {
    console.error("POST /api/auth/complete-profile failed:", err);
    res.status(500).json({ error: "Failed to save profile." });
  }
});

// Hydrate current authenticated user
authRouter.get("/me", async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    if (!userId) {
      res.status(401).json({ error: "Not authenticated." });
      return;
    }

    const { rows } = await query(
      `SELECT id, full_name, phone, whatsapp_phone, email, club_handle, is_profile_complete, is_verified, created_at
       FROM users WHERE id = $1::uuid LIMIT 1`,
      [userId]
    );

    if (rows.length === 0) {
      clearSessionCookie(res);
      res.status(401).json({ error: "Session user not found." });
      return;
    }

    res.json({ user: rows[0] });
  } catch (err) {
    console.error("GET /api/auth/me failed:", err);
    res.status(500).json({ error: "Failed to load user session." });
  }
});

// Logout
authRouter.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});
