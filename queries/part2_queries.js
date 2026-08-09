const spotify = db.getSiblingDB("spotify");

print("\n=== Завдання 1. Треки для вечірки ===");

const partyFilter = {
  "audio_features.danceability": { $gt: 0.7 },
  "audio_features.energy": { $gt: 0.7 },
  duration_ms: { $gte: 180000, $lte: 300000 },
};

const partyDistinct =
  spotify.tracks
    .aggregate([{ $match: partyFilter }, { $group: { _id: "$track_id" } }, { $count: "n" }])
    .toArray()[0]?.n ?? 0;
print(`Знайдено рядків (трек×жанр): ${spotify.tracks.countDocuments(partyFilter)}`);
print(`Унікальних треків: ${partyDistinct}`);
print("Перші 10 унікальних треків (за спаданням популярності):");
spotify.tracks
  .aggregate([
    { $match: partyFilter },
    {
      $group: {
        _id: "$track_id",
        track_name: { $first: "$track_name" },
        artists: { $first: "$artists" },
        popularity: { $max: "$popularity" },
        duration_ms: { $first: "$duration_ms" },
        danceability: { $first: "$audio_features.danceability" },
        energy: { $first: "$audio_features.energy" },
      },
    },
    { $sort: { popularity: -1, _id: 1 } },
    { $limit: 10 },
    {
      $project: {
        _id: 0,
        track_id: "$_id",
        track_name: 1,
        artists: 1,
        popularity: 1,
        duration_ms: 1,
        audio_features: { danceability: "$danceability", energy: "$energy" },
      },
    },
  ])
  .forEach(printjson);

print("\n=== Завдання 2. Виконавці, у яких усі треки популярні ===");

spotify.tracks
  .aggregate(
    [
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
          min_popularity: { $min: "$popularity" },
          avg_popularity: { $avg: "$popularity" },
        },
      },
      { $match: { track_count: { $gte: 3 }, min_popularity: { $gte: 60 } } },
      { $sort: { avg_popularity: -1, _id: 1 } },
      { $limit: 20 },
      {
        $project: {
          _id: 0,
          artist: "$_id",
          track_count: 1,
          min_popularity: { $round: ["$min_popularity", 1] },
          avg_popularity: { $round: ["$avg_popularity", 1] },
        },
      },
    ],
    { allowDiskUse: true }
  )
  .forEach(printjson);

print("\n=== Завдання 3. Нетипові треки (tempo > mean + 2*stdDev жанру) ===");

const outliers = spotify.tracks
  .aggregate(
    [
      {
        $group: {
          _id: "$track_genre",
          avg_tempo: { $avg: "$audio_features.tempo" },
          std_tempo: { $stdDevPop: "$audio_features.tempo" },
          tracks: {
            $push: {
              _id: "$_id",
              track_id: "$track_id",
              track_name: "$track_name",
              popularity: "$popularity",
              artists: "$artists",
              audio_features: { tempo: "$audio_features.tempo" },
            },
          },
        },
      },
      {
        $addFields: {
          outlier_threshold: {
            $add: ["$avg_tempo", { $multiply: [2, "$std_tempo"] }],
          },
        },
      },
      {
        $addFields: {
          outlier_tracks: {
            $sortArray: {
              input: {
                $filter: {
                  input: "$tracks",
                  as: "t",
                  cond: { $gt: ["$$t.audio_features.tempo", "$outlier_threshold"] },
                },
              },
              sortBy: { "audio_features.tempo": -1, track_id: 1 },
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          genre: "$_id",
          avg_tempo: { $round: ["$avg_tempo", 1] },
          outlier_threshold: { $round: ["$outlier_threshold", 1] },
          outlier_tracks: 1,
        },
      },
      { $sort: { genre: 1 } },
    ],
    { allowDiskUse: true }
  )
  .toArray();

const withOutliers = outliers.filter((g) => g.outlier_tracks.length > 0);
print(`Жанрів усього: ${outliers.length}`);
print(`Жанрів із нетиповими треками: ${withOutliers.length}`);
print("Повний результат по кожному жанру:");
outliers.forEach((g) => printjson(g));

print("\n=== Завдання 4. Треки для фонової роботи ===");

const workFilter = {
  "audio_features.loudness": { $lt: -10 },
  "audio_features.speechiness": { $lt: 0.1 },
  "audio_features.instrumentalness": { $gt: 0.5 },
  explicit: false,
};

const workDistinct =
  spotify.tracks
    .aggregate([{ $match: workFilter }, { $group: { _id: "$track_id" } }, { $count: "n" }])
    .toArray()[0]?.n ?? 0;
print(`Знайдено рядків (трек×жанр): ${spotify.tracks.countDocuments(workFilter)}`);
print(`Унікальних треків: ${workDistinct}`);
print("Перші 10 унікальних треків (за спаданням популярності):");
spotify.tracks
  .aggregate([
    { $match: workFilter },
    {
      $group: {
        _id: "$track_id",
        track_name: { $first: "$track_name" },
        artists: { $first: "$artists" },
        popularity: { $max: "$popularity" },
        loudness: { $first: "$audio_features.loudness" },
        speechiness: { $first: "$audio_features.speechiness" },
        instrumentalness: { $first: "$audio_features.instrumentalness" },
      },
    },
    { $sort: { popularity: -1, _id: 1 } },
    { $limit: 10 },
    {
      $project: {
        _id: 0,
        track_id: "$_id",
        track_name: 1,
        artists: 1,
        popularity: 1,
        audio_features: {
          loudness: "$loudness",
          speechiness: "$speechiness",
          instrumentalness: "$instrumentalness",
        },
      },
    },
  ])
  .forEach(printjson);
