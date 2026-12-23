import path from "node:path";

/**
 * Centralized filesystem paths used by the backend for local media/uploads.
 * Update FRONTEND_PUBLIC_DIR here if the frontend directory ever moves.
 */
export const FRONTEND_PUBLIC_DIR = path.resolve(process.cwd(), "../frontend/public");
export const UPLOADS_DIR = process.env.APP_ENV === "test" ? path.join(require("node:os").tmpdir(), "porunai-test-uploads") : path.join(FRONTEND_PUBLIC_DIR, "uploads");
export const BANQUET_MEDIA_DIR = path.join(FRONTEND_PUBLIC_DIR, "banquet");
export const COWORKING_MEDIA_DIR = path.join(FRONTEND_PUBLIC_DIR, "coworking");
export const COWORKING_SPECS_DIR = path.join(COWORKING_MEDIA_DIR, "specs");
