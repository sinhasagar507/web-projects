export const movies = Object.freeze([
  {
    id: "dhurandhar-the-revenge",
    title: "Dhurandhar The Revenge",
    description:
      "A high-energy action drama playing at ChaiCode Cinema for the starter booking flow.",
    language: "Hindi",
    genres: ["Action", "Drama"],
    durationMinutes: 148,
    certificate: "UA",
    releaseYear: 2026,
    posterUrl: "https://placehold.co/480x720?text=Dhurandhar",
    showtimes: [
      {
        id: "66666666-6666-6666-6666-666666666666",
        startsAt: "2026-05-03T18:30:00.000Z",
        screen: "Screen 1",
      },
      {
        id: "dhurandhar-night",
        startsAt: "2026-05-03T21:45:00.000Z",
        screen: "Screen 1",
      },
    ],
  },
  {
    id: "sql-city",
    title: "SQL City",
    description:
      "A playful mystery about transactions, locks, and one seat that everyone wants.",
    language: "English",
    genres: ["Mystery", "Comedy"],
    durationMinutes: 112,
    certificate: "U",
    releaseYear: 2026,
    posterUrl: "https://placehold.co/480x720?text=SQL+City",
    showtimes: [
      {
        id: "sql-city-matinee",
        startsAt: "2026-05-03T14:00:00.000Z",
        screen: "Screen 2",
      },
      {
        id: "sql-city-evening",
        startsAt: "2026-05-03T19:15:00.000Z",
        screen: "Screen 2",
      },
    ],
  },
  {
    id: "chai-at-midnight",
    title: "Chai At Midnight",
    description:
      "A cozy late-night story for developers who debug better with a hot cup nearby.",
    language: "Hindi",
    genres: ["Slice of Life", "Drama"],
    durationMinutes: 126,
    certificate: "U",
    releaseYear: 2026,
    posterUrl: "https://placehold.co/480x720?text=Chai+At+Midnight",
    showtimes: [
      {
        id: "chai-midnight",
        startsAt: "2026-05-04T00:05:00.000Z",
        screen: "Screen 3",
      },
    ],
  },
]);

export const seatMap = Object.freeze({
  totalSeats: 20,
  rows: [
    {
      label: "A",
      seats: [1, 2, 3, 4, 5],
    },
    {
      label: "B",
      seats: [6, 7, 8, 9, 10],
    },
    {
      label: "C",
      seats: [11, 12, 13, 14, 15],
    },
    {
      label: "D",
      seats: [16, 17, 18, 19, 20],
    },
  ],
});
