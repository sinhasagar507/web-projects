import { asyncHandler } from "../../common/utils/asyncHandler.js";
import { createUserBooking, getUserBookings } from "./bookings.service.js";

export const createBooking = asyncHandler(async (req, res) => {
  const result = await createUserBooking(req.user.id, req.validated.body);

  res.status(201).json({
    success: true,
    message: "Booking created successfully",
    data: result,
  });
});

export const myBookings = asyncHandler(async (req, res) => {
  const result = await getUserBookings(req.user.id);

  res.status(200).json({
    success: true,
    message: "Bookings fetched successfully",
    data: result,
  });
});
