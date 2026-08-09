import os
import sys
import pandas as pd
from pymongo import MongoClient
from tqdm import tqdm
from dotenv import load_dotenv

load_dotenv()

MONGO_URI = os.environ["MONGO_URI"]
DB_NAME = "spotify"
HW_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSV_PATH = os.path.join(HW_DIR, "data", "dataset.csv")
BATCH_SIZE = 1000

if not os.path.exists(CSV_PATH):
    os.makedirs(os.path.dirname(CSV_PATH), exist_ok=True)
    try:
        if os.path.exists(os.path.expanduser("~/.kaggle/kaggle.json")):
            print(f"{CSV_PATH} немає, завантажую датасет із Kaggle...")
            from kaggle.api.kaggle_api_extended import KaggleApi
            api = KaggleApi()
            api.authenticate()
            api.dataset_download_files(
                "maharshipandya/spotify-tracks-dataset",
                path=os.path.dirname(CSV_PATH),
                unzip=True,
            )
        else:
            import urllib.request
            print(f"{CSV_PATH} немає, завантажую датасет із HuggingFace-дзеркала...")
            urllib.request.urlretrieve(
                "https://huggingface.co/datasets/maharshipandya/"
                "spotify-tracks-dataset/resolve/main/dataset.csv",
                CSV_PATH,
            )
    except Exception as e:
        sys.exit(
            f"Не вдалося завантажити датасет ({e}).\n"
            "Покладіть dataset.csv у data/ вручну (Kaggle: maharshipandya/spotify-tracks-dataset)."
        )
    if not os.path.exists(CSV_PATH):
        sys.exit(f"Після завантаження не знайдено {CSV_PATH}.")

client = MongoClient(MONGO_URI)
db = client[DB_NAME]

df = pd.read_csv(CSV_PATH)
print(f"Завантажуємо {len(df)} треків...")

df["explicit"] = df["explicit"].astype(bool)

int_cols = ["popularity", "duration_ms", "key", "mode", "time_signature"]
for col in int_cols:
    df[col] = df[col].astype(int)

float_cols = [
    "danceability", "energy", "loudness", "speechiness",
    "acousticness", "instrumentalness", "liveness",
    "valence", "tempo"
]
for col in float_cols:
    df[col] = df[col].astype(float)

query = df["artists"].isna() | df["track_name"].isna()
records = df[~query].to_dict("records")

db["tracks_raw"].drop()

for i in tqdm(range(0, len(records), BATCH_SIZE)):
    db["tracks_raw"].insert_many(records[i : i + BATCH_SIZE])

print(f"Завантажено документів: {db['tracks_raw'].count_documents({})}")
print(f"Приклад документа:")
print(db["tracks_raw"].find_one())
