import { asyncHandler } from "../../common/utils/asyncHandler.js";
import {
  getMovieById,
  getMovieSeatMap,
  getMovies,
  getShowSeatAvailability,
} from "./movies.service.js";

export const listMovies = asyncHandler(async (req, res) => {
  const result = await getMovies();

  res.status(200).json({
    success: true,
    message: "Movies fetched successfully",
    data: result,
  });
});

export const movieDetails = asyncHandler(async (req, res) => {
  const result = await getMovieById(req.validated.params.movieId);

  res.status(200).json({
    success: true,
    message: "Movie fetched successfully",
    data: result,
  });
});

export const movieSeatMap = asyncHandler(async (req, res) => {
  const result = await getMovieSeatMap(req.validated.params.movieId, req.user);

  res.status(200).json({
    success: true,
    message: "Movie seat map fetched successfully",
    data: result,
  });
});

export const showSeatAvailability = asyncHandler(async (req, res) => {
  const result = await getShowSeatAvailability(req.validated.params.showId);

  res.status(200).json({
    success: true,
    message: "Show seat availability fetched successfully",
    data: result,
  });
});
