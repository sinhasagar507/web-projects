import { Router } from "express";

import { requireAuth } from "../../common/middleware/auth.middleware.js";
import { validate } from "../../common/middleware/validate.middleware.js";
import { createBooking, myBookings } from "./bookings.controller.js";
import CreateBookingDto from "./dto/create-booking.dto.js";

const router = Router();

router.post("/", requireAuth, validate(CreateBookingDto), createBooking);
router.get("/me", requireAuth, myBookings);

export default router;
