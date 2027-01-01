import { Router } from "express";

import { requireAuth } from "../../common/middleware/auth.middleware.js";
import {
  authForgotPasswordLimiter,
  authLoginLimiter,
  authRegisterLimiter,
} from "../../common/middleware/rate-limit.middleware.js";
import { validate } from "../../common/middleware/validate.middleware.js";
import {
  forgotPasswordController,
  login,
  me,
  refreshToken,
  register,
  resetPasswordController,
  verifyAccount,
} from "./auth.controller.js";
import ForgotPasswordDto from "./dto/forgot-password.dto.js";
import LoginDto from "./dto/login.dto.js";
import RefreshTokenDto from "./dto/refresh-token.dto.js";
import RegisterDto from "./dto/register.dto.js";
import ResetPasswordDto from "./dto/reset-password.dto.js";
import VerifyAccountDto from "./dto/verify-account.dto.js";

const router = Router();

router.post("/register", authRegisterLimiter, validate(RegisterDto), register);
router.get("/verify-account", validate(VerifyAccountDto), verifyAccount);
router.post("/login", authLoginLimiter, validate(LoginDto), login);
router.post("/refreshToken", validate(RefreshTokenDto), refreshToken);
router.post(
  "/forgot-password",
  authForgotPasswordLimiter,
  validate(ForgotPasswordDto),
  forgotPasswordController,
);
router.post(
  "/reset-password",
  validate(ResetPasswordDto),
  resetPasswordController,
);
router.get("/me", requireAuth, me);

export default router;
