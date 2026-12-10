const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Computes cookie options dynamically so HTTP localhost never receives `secure: true`
 * even if NODE_ENV=production, while HTTPS deployments use `secure: true, sameSite: "none"`.
 */
export const getCookieOptions = (req) => {
  const isHttpsRequest =
    Boolean(req?.secure) ||
    req?.headers?.["x-forwarded-proto"] === "https" ||
    (process.env.NODE_ENV === "production" &&
      String(process.env.CLIENT_URL || "").startsWith("https://"));

  return {
    httpOnly: true,
    secure: isHttpsRequest,
    sameSite: isHttpsRequest ? "none" : "lax",
    maxAge: SEVEN_DAYS_MS,
    path: "/",
  };
};

export default getCookieOptions();
