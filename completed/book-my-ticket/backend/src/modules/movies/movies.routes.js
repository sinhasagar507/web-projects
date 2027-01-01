import { Router } from "express";

import { requireAuth } from "../../common/middleware/auth.middleware.js";
import { validate } from "../../common/middleware/validate.middleware.js";
import MovieIdDto from "./dto/movie-id.dto.js";
import ShowIdDto from "./dto/show-id.dto.js";
import {
  listMovies,
  movieDetails,
  movieSeatMap,
  showSeatAvailability,
} from "./movies.controller.js";

const router = Router();

router.get("/", listMovies);
router.get("/shows/:showId/seats", validate(ShowIdDto), showSeatAvailability);
router.get(
  "/:movieId/seat-map",
  requireAuth,
  validate(MovieIdDto),
  movieSeatMap,
);
router.get("/:movieId", validate(MovieIdDto), movieDetails);

export default router;
