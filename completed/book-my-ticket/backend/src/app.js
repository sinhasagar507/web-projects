import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

import { env } from "./common/config/env.js";
import authRoutes from "./modules/auth/auth.routes.js";
import bookingRoutes from "./modules/bookings/bookings.routes.js";
import movieRoutes from "./modules/movies/movies.routes.js";

const app = express();

app.use(
  cors({
    origin: env.clientOrigin,
    credentials: true,
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Backend is healthy",
  });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/movies", movieRoutes);
app.use("/api/v1/bookings", bookingRoutes);

export default app;
