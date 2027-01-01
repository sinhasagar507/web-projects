import {
  buildInsertQuery,
  buildUpdateByIdQuery,
  getQueryable,
} from "../../common/utils/model.utils.js";

const movieSelect = `
  id,
  title,
  description,
  duration_minutes,
  language,
  genre,
  certificate,
  release_date,
  poster_url,
  is_active,
  created_at,
  updated_at
`;

const showSelect = `
  id,
  movie_id,
  screen_id,
  show_date,
  start_time,
  end_time,
  status,
  created_at,
  updated_at
`;

export async function createMovie(movieData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildInsertQuery(
    "movies",
    {
      title: movieData.title,
      description: movieData.description,
      duration_minutes: movieData.durationMinutes,
      language: movieData.language,
      genre: movieData.genre,
      certificate: movieData.certificate,
      release_date: movieData.releaseDate,
      poster_url: movieData.posterUrl,
      is_active: movieData.isActive,
    },
    movieSelect,
  );
  const result = await queryable.query(query.text, query.values);

  return result.rows[0];
}

export async function findMovies(filters = {}, options = {}) {
  const queryable = getQueryable(options.queryable);
  const clauses = [];
  const values = [];

  if (filters.isActive !== undefined) {
    values.push(filters.isActive);
    clauses.push(`is_active = $${values.length}`);
  }

  if (filters.language) {
    values.push(filters.language);
    clauses.push(`language = $${values.length}`);
  }

  const whereClause = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const result = await queryable.query(
    `
      SELECT ${movieSelect}
      FROM movies
      ${whereClause}
      ORDER BY release_date DESC, title ASC
    `,
    values,
  );

  return result.rows;
}

export async function findMovieById(movieId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `SELECT ${movieSelect} FROM movies WHERE id = $1 LIMIT 1`,
    [movieId],
  );

  return result.rows[0] || null;
}

export async function updateMovieById(movieId, movieData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildUpdateByIdQuery(
    "movies",
    movieId,
    {
      title: movieData.title,
      description: movieData.description,
      duration_minutes: movieData.durationMinutes,
      language: movieData.language,
      genre: movieData.genre,
      certificate: movieData.certificate,
      release_date: movieData.releaseDate,
      poster_url: movieData.posterUrl,
      is_active: movieData.isActive,
    },
    movieSelect,
  );

  if (!query) {
    return findMovieById(movieId, options);
  }

  const result = await queryable.query(query.text, query.values);

  return result.rows[0] || null;
}

export async function createShow(showData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildInsertQuery(
    "shows",
    {
      movie_id: showData.movieId,
      screen_id: showData.screenId,
      show_date: showData.showDate,
      start_time: showData.startTime,
      end_time: showData.endTime,
      status: showData.status,
    },
    showSelect,
  );
  const result = await queryable.query(query.text, query.values);

  return result.rows[0];
}

export async function findShowsByMovieId(movieId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT ${showSelect}
      FROM shows
      WHERE movie_id = $1
      ORDER BY show_date ASC, start_time ASC
    `,
    [movieId],
  );

  return result.rows;
}

export async function findShowById(showId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `SELECT ${showSelect} FROM shows WHERE id = $1 LIMIT 1`,
    [showId],
  );

  return result.rows[0] || null;
}

export async function findShowDetailsById(showId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT
        shows.id,
        shows.movie_id,
        shows.screen_id,
        shows.show_date,
        shows.start_time,
        shows.end_time,
        shows.status,
        movies.title AS movie_title,
        movies.language AS movie_language,
        screens.name AS screen_name,
        theatres.name AS theatre_name,
        cities.name AS city_name
      FROM shows
      INNER JOIN movies ON movies.id = shows.movie_id
      INNER JOIN screens ON screens.id = shows.screen_id
      INNER JOIN theatres ON theatres.id = screens.theatre_id
      INNER JOIN cities ON cities.id = theatres.city_id
      WHERE shows.id = $1
      LIMIT 1
    `,
    [showId],
  );

  return result.rows[0] || null;
}

export async function updateShowById(showId, showData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildUpdateByIdQuery(
    "shows",
    showId,
    {
      movie_id: showData.movieId,
      screen_id: showData.screenId,
      show_date: showData.showDate,
      start_time: showData.startTime,
      end_time: showData.endTime,
      status: showData.status,
    },
    showSelect,
  );

  if (!query) {
    return findShowById(showId, options);
  }

  const result = await queryable.query(query.text, query.values);

  return result.rows[0] || null;
}
