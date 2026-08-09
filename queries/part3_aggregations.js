const spotify = db.getSiblingDB("spotify");

const artistTrackStages = [
  { $unwind: "$artists" },
  {
    $group: {
      _id: { artist: "$artists", track_id: "$track_id" },
      popularity: { $max: "$popularity" },
    },
  },
  {
    $group: {
      _id: "$_id.artist",
      track_count: { $sum: 1 },
      avg_popularity: { $avg: "$popularity" },
    },
  },
];

print("\n=== Завдання 1. Топ-10 виконавців за середньою популярністю ===");

spotify.tracks
  .aggregate(
    [
      ...artistTrackStages,
      { $match: { track_count: { $gte: 5 } } },
      { $sort: { avg_popularity: -1, _id: 1 } },
      { $limit: 10 },
      {
        $project: {
          _id: 0,
          artist: "$_id",
          avg_popularity: { $round: ["$avg_popularity", 1] },
        },
      },
    ],
    { allowDiskUse: true }
  )
  .forEach(printjson);

print("\n=== Завдання 2. Розподіл треків за настроєм ===");

spotify.tracks
  .aggregate(
    [
      {
        $group: {
          _id: "$track_id",
          valence: { $first: "$audio_features.valence" },
          energy: { $first: "$audio_features.energy" },
        },
      },
      {
        $addFields: {
          mood: {
            $switch: {
              branches: [
                {
                  case: {
                    $and: [{ $gte: ["$valence", 0.5] }, { $gte: ["$energy", 0.5] }],
                  },
                  then: "happy",
                },
                {
                  case: {
                    $and: [{ $lt: ["$valence", 0.5] }, { $gte: ["$energy", 0.5] }],
                  },
                  then: "angry",
                },
                {
                  case: {
                    $and: [{ $gte: ["$valence", 0.5] }, { $lt: ["$energy", 0.5] }],
                  },
                  then: "calm",
                },
              ],
              default: "sad",
            },
          },
        },
      },
      { $group: { _id: "$mood", track_count: { $sum: 1 } } },
      { $sort: { track_count: -1, _id: 1 } },
      { $project: { _id: 0, mood: "$_id", track_count: 1 } },
    ],
    { allowDiskUse: true }
  )
  .forEach(printjson);

print("\n=== Завдання 3. Найбільш «танцювальний» жанр ===");

spotify.tracks
  .aggregate([
    {
      $group: {
        _id: "$track_genre",
        track_count: { $sum: 1 },
        avg_danceability: { $avg: "$audio_features.danceability" },
        avg_energy: { $avg: "$audio_features.energy" },
        avg_valence: { $avg: "$audio_features.valence" },
      },
    },
    { $match: { track_count: { $gte: 100 } } },
    { $sort: { avg_danceability: -1, _id: 1 } },
    { $limit: 10 },
    {
      $project: {
        _id: 0,
        genre: "$_id",
        avg_danceability: { $round: ["$avg_danceability", 3] },
        avg_energy: { $round: ["$avg_energy", 3] },
        avg_valence: { $round: ["$avg_valence", 3] },
        track_count: 1,
      },
    },
  ])
  .forEach(printjson);

print("\n=== Теор. питання 1а: поріг 1 трек (топ-5) ===");
spotify.tracks
  .aggregate(
    [
      ...artistTrackStages,
      { $match: { track_count: { $gte: 1 } } },
      { $sort: { avg_popularity: -1, _id: 1 } },
      { $limit: 5 },
      {
        $project: {
          _id: 0,
          artist: "$_id",
          track_count: 1,
          avg_popularity: { $round: ["$avg_popularity", 1] },
        },
      },
    ],
    { allowDiskUse: true }
  )
  .forEach(printjson);

print("\n=== Теор. питання 1б: поріг > 50 треків (топ-5) ===");
spotify.tracks
  .aggregate(
    [
      ...artistTrackStages,
      { $match: { track_count: { $gt: 50 } } },
      { $sort: { avg_popularity: -1, _id: 1 } },
      { $limit: 5 },
      {
        $project: {
          _id: 0,
          artist: "$_id",
          track_count: 1,
          avg_popularity: { $round: ["$avg_popularity", 1] },
        },
      },
    ],
    { allowDiskUse: true }
  )
  .forEach(printjson);

print("\n=== Теор. питання 2: розподіл кількості треків по жанрах ===");
const genreCounts = spotify.tracks
  .aggregate([
    { $group: { _id: "$track_genre", n: { $sum: 1 } } },
    {
      $group: {
        _id: null,
        genres: { $sum: 1 },
        min_n: { $min: "$n" },
        max_n: { $max: "$n" },
        between_50_99: { $sum: { $cond: [{ $and: [{ $gte: ["$n", 50] }, { $lt: ["$n", 100] }] }, 1, 0] } },
      },
    },
    { $project: { _id: 0 } },
  ])
  .toArray()[0];
printjson(genreCounts);
print("Жанрів у діапазоні 50–99 треків немає -> пороги 50 і 100 дають той самий результат.");
