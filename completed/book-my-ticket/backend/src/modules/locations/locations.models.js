import {
  buildInsertQuery,
  buildUpdateByIdQuery,
  getQueryable,
} from "../../common/utils/model.utils.js";

const citySelect = `
  id,
  name,
  state,
  country,
  created_at,
  updated_at
`;

const theatreSelect = `
  id,
  city_id,
  name,
  address,
  latitude,
  longitude,
  created_at,
  updated_at
`;

const screenSelect = `
  id,
  theatre_id,
  name,
  total_rows,
  total_columns,
  created_at,
  updated_at
`;

export async function createCity(cityData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildInsertQuery(
    "cities",
    {
      name: cityData.name,
      state: cityData.state,
      country: cityData.country,
    },
    citySelect,
  );
  const result = await queryable.query(query.text, query.values);

  return result.rows[0];
}

export async function findCities(options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `SELECT ${citySelect} FROM cities ORDER BY name ASC`,
  );

  return result.rows;
}

export async function findCityById(cityId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `SELECT ${citySelect} FROM cities WHERE id = $1 LIMIT 1`,
    [cityId],
  );

  return result.rows[0] || null;
}

export async function updateCityById(cityId, cityData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildUpdateByIdQuery(
    "cities",
    cityId,
    {
      name: cityData.name,
      state: cityData.state,
      country: cityData.country,
    },
    citySelect,
  );

  if (!query) {
    return findCityById(cityId, options);
  }

  const result = await queryable.query(query.text, query.values);

  return result.rows[0] || null;
}

export async function createTheatre(theatreData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildInsertQuery(
    "theatres",
    {
      city_id: theatreData.cityId,
      name: theatreData.name,
      address: theatreData.address,
      latitude: theatreData.latitude,
      longitude: theatreData.longitude,
    },
    theatreSelect,
  );
  const result = await queryable.query(query.text, query.values);

  return result.rows[0];
}

export async function findTheatresByCityId(cityId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT ${theatreSelect}
      FROM theatres
      WHERE city_id = $1
      ORDER BY name ASC
    `,
    [cityId],
  );

  return result.rows;
}

export async function findTheatreById(theatreId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `SELECT ${theatreSelect} FROM theatres WHERE id = $1 LIMIT 1`,
    [theatreId],
  );

  return result.rows[0] || null;
}

export async function updateTheatreById(theatreId, theatreData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildUpdateByIdQuery(
    "theatres",
    theatreId,
    {
      city_id: theatreData.cityId,
      name: theatreData.name,
      address: theatreData.address,
      latitude: theatreData.latitude,
      longitude: theatreData.longitude,
    },
    theatreSelect,
  );

  if (!query) {
    return findTheatreById(theatreId, options);
  }

  const result = await queryable.query(query.text, query.values);

  return result.rows[0] || null;
}

export async function createScreen(screenData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildInsertQuery(
    "screens",
    {
      theatre_id: screenData.theatreId,
      name: screenData.name,
      total_rows: screenData.totalRows,
      total_columns: screenData.totalColumns,
    },
    screenSelect,
  );
  const result = await queryable.query(query.text, query.values);

  return result.rows[0];
}

export async function findScreensByTheatreId(theatreId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT ${screenSelect}
      FROM screens
      WHERE theatre_id = $1
      ORDER BY name ASC
    `,
    [theatreId],
  );

  return result.rows;
}

export async function findScreenById(screenId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `SELECT ${screenSelect} FROM screens WHERE id = $1 LIMIT 1`,
    [screenId],
  );

  return result.rows[0] || null;
}

export async function updateScreenById(screenId, screenData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildUpdateByIdQuery(
    "screens",
    screenId,
    {
      theatre_id: screenData.theatreId,
      name: screenData.name,
      total_rows: screenData.totalRows,
      total_columns: screenData.totalColumns,
    },
    screenSelect,
  );

  if (!query) {
    return findScreenById(screenId, options);
  }

  const result = await queryable.query(query.text, query.values);

  return result.rows[0] || null;
}
