import { ApiError } from "../../common/utils/ApiError.js";
import { findShowDetailsById } from "./movies.models.js";
import { movies, seatMap } from "./movies.mock.js";
import { findShowSeatAvailability } from "../seats/seats.models.js";

function toMovieSummary(movie) {
  return {
    id: movie.id,
    title: movie.title,
    language: movie.language,
    genres: movie.genres,
    durationMinutes: movie.durationMinutes,
    certificate: movie.certificate,
    releaseYear: movie.releaseYear,
    posterUrl: movie.posterUrl,
    showtimes: movie.showtimes,
  };
}

export async function getMovies() {
  return {
    movies: movies.map(toMovieSummary),
  };
}

export async function getMovieById(movieId) {
  const movie = movies.find((item) => item.id === movieId);

  if (!movie) {
    throw new ApiError(404, "Movie not found");
  }

  return {
    movie,
  };
}

export async function getMovieSeatMap(movieId, user) {
  const { movie } = await getMovieById(movieId);

  return {
    movie: toMovieSummary(movie),
    seatMap,
    bookingContext: {
      movieId: movie.id,
      userId: user.id,
      nextStep: "POST /api/v1/bookings",
    },
  };
}

function toSeatAvailabilityResponse(seat) {
  return {
    id: seat.id,
    rowLabel: seat.row_label,
    seatNumber: seat.seat_number,
    category: seat.category_name,
    isAccessible: seat.is_accessible,
    price: Number(Number(seat.price || 0).toFixed(2)),
    currency: seat.currency || "INR",
    status: seat.status,
  };
}

export async function getShowSeatAvailability(showId) {
  const show = await findShowDetailsById(showId);

  if (!show) {
    throw new ApiError(404, "Show not found");
  }

  const seats = await findShowSeatAvailability(showId);
  const availableSeatCount = seats.filter((seat) => {
    return seat.status === "available";
  }).length;

  return {
    show: {
      id: show.id,
      movieId: show.movie_id,
      movieTitle: show.movie_title,
      theatreName: show.theatre_name,
      screenName: show.screen_name,
      cityName: show.city_name,
      showDate: show.show_date,
      startTime: show.start_time,
      endTime: show.end_time,
      status: show.status,
    },
    totalSeats: seats.length,
    availableSeatCount,
    bookedSeatCount: seats.length - availableSeatCount,
    seats: seats.map(toSeatAvailabilityResponse),
  };
}
