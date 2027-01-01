import { ApiError } from "../utils/ApiError.js";
import { verifyAccessToken } from "../utils/jwt.utils.js";

export function requireAuth(req, res, next) {
  const authorizationHeader = req.headers.authorization || "";
  const [scheme, token] = authorizationHeader.split(" ");

  if (scheme !== "Bearer" || !token) {
    return next(new ApiError(401, "Authentication required"));
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
    };
    return next();
  } catch (error) {
    return next(new ApiError(401, error.message || "Invalid access token"));
  }
}
