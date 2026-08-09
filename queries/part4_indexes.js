const spotify = db.getSiblingDB("spotify");

function summary(label, exp) {
  const st = exp.executionStats;
  const wp = exp.queryPlanner.winningPlan.queryPlan ?? exp.queryPlanner.winningPlan;
  let ixName = null;
  (function walk(stage) {
    if (!stage) return;
    if (stage.indexName) ixName = stage.indexName;
    if (stage.inputStage) walk(stage.inputStage);
    if (stage.inputStages) stage.inputStages.forEach(walk);
    if (stage.queryPlan) walk(stage.queryPlan);
  })(wp);

  print(`\n--- ${label} ---`);
  print(`  winningPlan stage:   ${wp.stage}${wp.inputStage ? " <- " + wp.inputStage.stage : ""}`);
  print(`  indexName:           ${ixName}`);
  print(`  nReturned:           ${st.nReturned}`);
  print(`  totalKeysExamined:   ${st.totalKeysExamined}`);
  print(`  totalDocsExamined:   ${st.totalDocsExamined}`);
  print(`  executionTimeMillis: ${st.executionTimeMillis}`);
}

print("\n============================================================");
print("Завдання 1. Індекс під точний збіг + діапазон + сортування");
print("============================================================");

["genre_popularity_danceability", "work_music_idx"].forEach((name) => {
  if (spotify.tracks.getIndexes().some((ix) => ix.name === name)) {
    spotify.tracks.dropIndex(name);
    print(`Скинуто індекс попереднього запуску: ${name}`);
  }
});

const q1 = { track_genre: "pop", "audio_features.danceability": { $gte: 0.7 } };
const sort1 = { popularity: -1 };

const before = spotify.tracks.find(q1).sort(sort1).explain("executionStats");
summary("ДО індексу (очікуємо COLLSCAN + SORT у пам'яті)", before);

const ix1 = spotify.tracks.createIndex(
  { track_genre: 1, popularity: -1, "audio_features.danceability": 1 },
  { name: "genre_popularity_danceability" }
);
print(`\nСтворено індекс: ${ix1}`);

const after = spotify.tracks.find(q1).sort(sort1).explain("executionStats");
summary("ПІСЛЯ індексу (очікуємо IXSCAN, без окремого SORT)", after);

print("\n============================================================");
print("Завдання 2. Складений індекс для фонової музики");
print("============================================================");

const ix2 = spotify.tracks.createIndex(
  {
    explicit: 1,
    "audio_features.instrumentalness": 1,
    "audio_features.speechiness": 1,
  },
  { name: "work_music_idx" }
);
print(`Створено індекс: ${ix2}`);

const q2 = {
  "audio_features.instrumentalness": { $gt: 0.5 },
  "audio_features.speechiness": { $lt: 0.1 },
  explicit: false,
};
const exp2 = spotify.tracks.find(q2).explain("executionStats");
summary("Пошук музики для роботи (очікуємо IXSCAN work_music_idx)", exp2);

print("\n============================================================");
print("Завдання 3. Перевірка на covered query");
print("============================================================");

const q3 = { track_genre: "pop", popularity: { $gte: 70 } };

const exp3a = spotify.tracks.find(q3).explain("executionStats");
summary("q3 без проєкції (FETCH обов'язковий -> НЕ covered)", exp3a);

const exp3b = spotify.tracks
  .find(q3, { _id: 0, track_genre: 1, popularity: 1 })
  .explain("executionStats");
summary("q3 з проєкцією {track_genre, popularity, _id:0}", exp3b);

print("\nПоточні індекси колекції tracks:");
spotify.tracks.getIndexes().forEach((ix) => printjson({ name: ix.name, key: ix.key }));
