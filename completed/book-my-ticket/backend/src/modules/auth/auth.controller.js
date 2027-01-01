import { asyncHandler } from "../../common/utils/asyncHandler.js";
import {
  forgotPassword,
  getCurrentUser,
  loginUser,
  refreshUserToken,
  registerUser,
  resetPassword,
  verifyUserAccount,
} from "./auth.service.js";

export const register = asyncHandler(async (req, res) => {
  const result = await registerUser(req.validated.body);

  res.status(201).json({
    success: true,
    message: "User registered successfully",
    data: result,
  });
});

export const verifyAccount = asyncHandler(async (req, res) => {
  const result = await verifyUserAccount(req.validated.query);

  res.status(200).json({
    success: true,
    message: "Account verified successfully",
    data: result,
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.validated.body);

  res.status(200).json({
    success: true,
    message: "Login successful",
    data: result,
  });
});

export const refreshToken = asyncHandler(async (req, res) => {
  const result = await refreshUserToken({
    refreshToken: req.validated.body.refreshToken,
  });

  res.status(200).json({
    success: true,
    message: "Token refreshed successfully",
    data: result,
  });
});

export const forgotPasswordController = asyncHandler(async (req, res) => {
  const result = await forgotPassword(req.validated.body);

  res.status(200).json({
    success: true,
    message: result.message,
  });
});

export const resetPasswordController = asyncHandler(async (req, res) => {
  const result = await resetPassword(req.validated.body);

  res.status(200).json({
    success: true,
    message: result.message,
  });
});

export const me = asyncHandler(async (req, res) => {
  const result = await getCurrentUser(req.user.id);

  res.status(200).json({
    success: true,
    message: "Current user fetched successfully",
    data: result,
  });
});
