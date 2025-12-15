"""FarmEasy backend service exposing metadata, soil, and forecast APIs."""

import datetime
import io
import json
import os
from pathlib import Path

import numpy as np
import pandas as pd
from flask import Flask, jsonify, request
from flask_cors import CORS
import joblib
from PIL import Image
from sklearn.neighbors import KNeighborsClassifier
import requests

try:
    import tensorflow as tf
    from tensorflow.keras.applications.mobilenet_v2 import preprocess_input
except ImportError:  # TensorFlow is optional in lightweight deployments
    tf = None
    preprocess_input = None

try:
    from metadata import CROP_REQUIREMENTS, INDIA_LOCATIONS
except ModuleNotFoundError:  # Package import (python -m farmeasy.backend)
    from .metadata import CROP_REQUIREMENTS, INDIA_LOCATIONS


APP_ROOT = Path(__file__).parent
DATA_DIR = APP_ROOT
PRICE_FILE = DATA_DIR / "crop_price_dataset.csv"
PRODUCTION_FILE = DATA_DIR / "crop_production.csv"
CLASS_INDEX_FILE = DATA_DIR / "class_indices.json"
SOIL_TRAIN_DIR = APP_ROOT / "Soil_Train"
OPEN_WEATHER_KEY = os.getenv("FARMEASY_WEATHER_KEY", "e5687a4bb5cc13a4e7ac6f59ccc44383")
HECTARE_PER_ACRE = 0.404686
DEBUG_MODE = os.getenv("FARMEASY_DEBUG", "1").lower() not in {"0", "false", "no"}
PORT = int(os.getenv("FARMEASY_PORT", "5000"))

app = Flask(__name__)
CORS(app)


def _load_csv(path, **kwargs):
    if not path.exists():
        return pd.DataFrame()
    try:
        return pd.read_csv(path, **kwargs)
    except Exception:
        return pd.DataFrame()


def load_price_data():
    df = _load_csv(PRICE_FILE)
    if df.empty:
        return df
    try:
        df["month"] = pd.to_datetime(df["month"], errors="coerce")
    except Exception:
        pass
    return df


def load_production_data():
    df = _load_csv(PRODUCTION_FILE)
    if df.empty:
        return df
    numeric_cols = ["Area", "Production"]
    for col in numeric_cols:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    return df.dropna(subset=numeric_cols)


PRICE_DATA = load_price_data()
PRODUCTION_DATA = load_production_data()


def load_resources():
    resources = {
        "soil_model": None,
        "soil_classes": ["Alluvial", "Black", "Clay", "Red"],
        "hist_price_model": None,
        "hist_encoder": None,
        "curr_price_model": None,
        "curr_encoder": None,
        "prod_model": None,
        "prod_encoder": None,
    }

    if tf is not None:
        try:
            resources["soil_model"] = tf.keras.models.load_model(APP_ROOT / "soil_analysis_model.h5")
            if CLASS_INDEX_FILE.exists():
                with CLASS_INDEX_FILE.open("r", encoding="utf-8") as fh:
                    indices = json.load(fh)
                resources["soil_classes"] = [k for k, v in sorted(indices.items(), key=lambda item: item[1])]
        except Exception:
            resources["soil_model"] = None

    try:
        resources["hist_price_model"] = joblib.load(APP_ROOT / "price_model.pkl")
        resources["hist_encoder"] = joblib.load(APP_ROOT / "encoders.pkl")
    except Exception:
        pass

    try:
        resources["curr_price_model"] = joblib.load(APP_ROOT / "msp_model.pkl")
        resources["curr_encoder"] = joblib.load(APP_ROOT / "msp_encoder.pkl")
    except Exception:
        pass

    try:
        resources["prod_model"] = joblib.load(APP_ROOT / "production_model.pkl")
        resources["prod_encoder"] = joblib.load(APP_ROOT / "production_encoders.pkl")
    except Exception:
        pass

    return resources


RESOURCES = load_resources()


def train_soil_color_classifier(max_samples=250):
    if not SOIL_TRAIN_DIR.exists():
        return None
    features = []
    labels = []
    for soil_folder in sorted(SOIL_TRAIN_DIR.iterdir()):
        if not soil_folder.is_dir():
            continue
        for idx, image_path in enumerate(sorted(soil_folder.glob("*.jpg"))):
            if max_samples and idx >= max_samples:
                break
            try:
                img = Image.open(image_path)
            except Exception:
                continue
            feat = extract_soil_features(img)
            if feat is None:
                continue
            features.append(feat)
            labels.append(soil_folder.name)
    if not features:
        return None
    neighbors = min(5, len(features))
    model = KNeighborsClassifier(n_neighbors=neighbors)
    model.fit(features, labels)
    return model


def extract_soil_features(image: Image.Image, bins=16):
    try:
        hsv = image.convert("HSV").resize((96, 96))
    except Exception:
        return None
    arr = np.array(hsv, dtype=np.float32)
    channels = []
    for idx in range(3):
        channel_data = arr[:, :, idx].flatten()
        hist, _ = np.histogram(channel_data, bins=bins, range=(0, 255), density=True)
        channels.append(hist)
        channels.append([channel_data.mean(), channel_data.std()])
    features = np.concatenate([np.array(chunk, dtype=np.float32) for chunk in channels])
    if np.isnan(features).any():
        return None
    return features


SOIL_COLOR_CLASSIFIER = train_soil_color_classifier()


def fetch_weather(query, mode="city"):
    if not OPEN_WEATHER_KEY:
        return {"temp": 27, "rainfall": 0, "name": "Unknown", "humidity": 50}

    url = "http://api.openweathermap.org/data/2.5/weather"
    params = {"appid": OPEN_WEATHER_KEY, "units": "metric"}
    if mode == "zip":
        params["zip"] = f"{query},IN"
    else:
        params["q"] = f"{query},IN"

    try:
        response = requests.get(url, params=params, timeout=8)
        data = response.json()
        if response.status_code == 200:
            rain = data.get("rain", {}).get("1h", 0)
            weather_icon = data.get("weather", [{}])[0].get("main", "Clouds")
            return {
                "temp": data.get("main", {}).get("temp", 27),
                "rainfall": rain or 0,
                "name": data.get("name", "Unknown"),
                "humidity": data.get("main", {}).get("humidity", 50),
                "condition": weather_icon,
            }
    except Exception:
        pass
    return {"temp": 27, "rainfall": 0, "name": "Unknown", "humidity": 50, "condition": "Clouds"}


def predict_soil_type(image: Image.Image):
    color_guess = classify_soil_by_color(image)

    model = RESOURCES.get("soil_model")
    tf_guess = None
    if model is not None and preprocess_input is not None:
        try:
            img = image.resize((224, 224))
            img_array = np.expand_dims(preprocess_input(np.array(img)), axis=0)
            pred = model.predict(img_array)
            classes = RESOURCES.get("soil_classes", [])
            if len(classes):
                tf_guess = classes[int(np.argmax(pred))]
        except Exception:
            tf_guess = None

    if color_guess and tf_guess:
        if color_guess.lower() != tf_guess.lower():
            return color_guess
        return tf_guess
    if color_guess:
        return color_guess
    if tf_guess:
        return tf_guess
    return "Unknown"


def classify_soil_by_color(image: Image.Image):
    if SOIL_COLOR_CLASSIFIER is None:
        return None
    features = extract_soil_features(image)
    if features is None:
        return None
    try:
        return SOIL_COLOR_CLASSIFIER.predict([features])[0]
    except Exception:
        return None


def evaluate_soil_suitability(soil_type: str, crop_name: str):
    if not soil_type or not crop_name:
        return None

    canonical = None
    requirements = None
    for key, req in CROP_REQUIREMENTS.items():
        if key.lower() == crop_name.lower():
            canonical = key
            requirements = req
            break

    if requirements is None:
        return {
            "crop": crop_name,
            "suitable": None,
            "advice": f"No agronomic data available for {crop_name}.",
            "preferred_soils": [],
        }

    soil_match = any(term.lower() in soil_type.lower() for term in requirements["soil_types"])
    if soil_match:
        advice = f"{soil_type} suits {canonical}. {requirements['advice']}"
    else:
        preferred = ", ".join(requirements["soil_types"])
        advice = (
            f"{soil_type} is not ideal for {canonical}. "
            f"Recommended soils: {preferred}. {requirements['advice']}"
        )

    return {
        "crop": canonical,
        "suitable": soil_match,
        "advice": advice,
        "preferred_soils": requirements["soil_types"],
    }


def fallback_yield(state, district, season, crop, acres):
    if PRODUCTION_DATA.empty:
        return round(acres * 1.2, 2)

    df = PRODUCTION_DATA.copy()

    def _lower(col):
        return df[col].str.lower()

    if state:
        df = df[_lower("State_Name") == state.lower()]
    if district and not df.empty:
        df = df[_lower("District_Name") == district.lower()]
    if crop and not df.empty:
        df = df[_lower("Crop") == crop.lower()]
    if df.empty and crop:
        df = PRODUCTION_DATA[_lower("Crop") == crop.lower()]

    if df.empty or df["Area"].sum() == 0:
        return round(acres * 1.0, 2)

    yield_per_hectare = df["Production"].sum() / df["Area"].sum()
    hectares = acres * HECTARE_PER_ACRE
    return round(max(0, yield_per_hectare * hectares), 2)


def predict_yield(state, district, season, crop, area):
    model = RESOURCES.get("prod_model")
    encoders = RESOURCES.get("prod_encoder")
    if model and encoders:
        try:
            now = datetime.date.today()
            inputs = np.array([[
                encoders["State_Name"].get(state, 0),
                encoders["District_Name"].get(district, 0),
                now.year,
                encoders["Season"].get(season, 0),
                encoders["Crop"].get(crop, 0),
                area,
            ]])
            return round(max(0, model.predict(inputs)[0]), 2)
        except Exception:
            pass
    return fallback_yield(state, district, season, crop, area)


def fallback_price_from_dataset(crop, state, district):
    if PRICE_DATA.empty:
        return 2000.0
    df = PRICE_DATA.copy()
    df["commodity_name"] = df["commodity_name"].str.lower()
    df = df[df["commodity_name"] == crop.lower()]
    if df.empty:
        return 2000.0
    if state and "state_name" in df.columns:
        narrowed = df[df["state_name"].str.lower() == state.lower()]
        if not narrowed.empty:
            df = narrowed
    if district and "district_name" in df.columns:
        narrowed = df[df["district_name"].str.lower() == district.lower()]
        if not narrowed.empty:
            df = narrowed
    return round(df["avg_modal_price"].tail(6).mean(), 2)


def get_hybrid_price(crop, state, district, rainfall):
    price_hist = 0.0
    price_curr = 0.0
    hist_model = RESOURCES.get("hist_price_model")
    hist_enc = RESOURCES.get("hist_encoder")
    curr_model = RESOURCES.get("curr_price_model")
    curr_enc = RESOURCES.get("curr_encoder")

    if hist_model and hist_enc:
        try:
            commodity_key = "commodity" if "commodity" in hist_enc else "commodity_name"
            now = datetime.date.today()
            inputs = np.array([[
                hist_enc[commodity_key].get(crop, 0),
                hist_enc["state_name"].get(state, 0),
                hist_enc["district_name"].get(district, 0),
                now.month,
                now.year,
            ]])
            price_hist = float(hist_model.predict(inputs)[0])
            if rainfall < 20:
                price_hist *= 1.05
            elif rainfall > 150:
                price_hist *= 1.1
        except Exception:
            price_hist = 0.0

    if curr_model and curr_enc:
        try:
            c_code = curr_enc.get(crop, 0)
            price_curr = float(curr_model.predict(np.array([[c_code]]))[0])
        except Exception:
            price_curr = 0.0

    if price_hist and price_curr:
        return round((price_hist + price_curr) / 2, 2), "Hybrid (Historical + MSP)"
    if price_curr:
        return round(price_curr, 2), "MSP/Market (Current Data)"
    if price_hist:
        return round(price_hist, 2), "Historical Trend"

    dataset_price = fallback_price_from_dataset(crop, state, district)
    return dataset_price, "Commodity Dataset Average"


def check_feasibility(crop, temp, month, soil):
    req = CROP_REQUIREMENTS.get(crop)
    if not req:
        return True, "Conditions look acceptable."
    issues = []
    if month not in req["sowing_months"]:
        issues.append(
            f"Wrong season: ideal sowing months are {', '.join(map(str, req['sowing_months']))}."
        )
    if temp < req["min_temp"]:
        issues.append(f"Too cold: needs at least {req['min_temp']}°C; current {temp}°C.")
    elif temp > req["max_temp"]:
        issues.append(f"Too hot: keep below {req['max_temp']}°C; current {temp}°C.")
    soil_match = any(s.lower() in soil.lower() for s in req["soil_types"])
    if not soil_match:
        issues.append(f"Soil mismatch: prefers {', '.join(req['soil_types'])} but detected {soil}.")

    if issues:
        return False, " ".join(issues) + f" Advice: {req['advice']}"
    return True, f"All agronomic checks passed. {req['advice']}"


def get_alternative_crops(temp, month, soil, excluded):
    matches = []
    for crop, req in CROP_REQUIREMENTS.items():
        if crop == excluded:
            continue
        if month not in req["sowing_months"]:
            continue
        if not req["min_temp"] <= temp <= req["max_temp"]:
            continue
        if not any(s.lower() in soil.lower() for s in req["soil_types"]):
            continue
        matches.append(crop)
    return matches


def generate_conclusion(profit, feasible, crop, soil):
    if profit > 0 and feasible:
        return f"Highly recommended: {crop} in {soil} expected to be profitable."
    if profit > 0 and not feasible:
        return f"Profitable on paper, but agronomic risk is high for {crop}."
    if profit < 0:
        return f"Not recommended: projected loss for {crop}."
    return "Neutral outlook: review inputs and re-run."


def build_price_series(crop, limit=12):
    if PRICE_DATA.empty:
        return []
    df = PRICE_DATA.copy()
    df = df[df["commodity_name"].str.lower() == crop.lower()]
    if df.empty:
        return []
    df = df.sort_values("month").tail(limit)
    return [
        {"label": row["month"].strftime("%b %Y"), "price": round(float(row["avg_modal_price"]), 2)}
        for _, row in df.iterrows()
        if isinstance(row["month"], pd.Timestamp)
    ]


def build_historical_table(crop, years=10):
    if PRICE_DATA.empty:
        return []
    df = PRICE_DATA.copy()
    df = df[df["commodity_name"].str.lower() == crop.lower()]
    if df.empty:
        return []
    df = df.dropna(subset=["month"])
    df["year"] = df["month"].dt.year
    grouped = (
        df.groupby("year")[["avg_modal_price", "avg_min_price", "avg_max_price"]]
        .mean()
        .round(2)
        .reset_index()
        .sort_values("year", ascending=False)
        .head(years)
    )
    return [
        {
            "year": int(row["year"]),
            "avg": float(row["avg_modal_price"]),
            "min": float(row["avg_min_price"]),
            "max": float(row["avg_max_price"]),
        }
        for _, row in grouped.iterrows()
    ]


def build_daily_forecast(crop, days=30):
    if PRICE_DATA.empty:
        return [{"day": idx + 1, "price": 2000.0} for idx in range(days)]
    df = PRICE_DATA.copy()
    df = df[df["commodity_name"].str.lower() == crop.lower()]
    if df.empty:
        return [{"day": idx + 1, "price": 2000.0} for idx in range(days)]
    df = df.sort_values("month").tail(18)
    prices = df["avg_modal_price"].to_numpy()
    if len(prices) < 2:
        baseline = float(prices[-1]) if len(prices) else 2000.0
        return [{"day": idx + 1, "price": round(baseline, 2)} for idx in range(days)]
    x = np.arange(len(prices))
    coeffs = np.polyfit(x, prices, 1)
    trend = np.poly1d(coeffs)
    start = len(prices) - 1
    series = []
    for day in range(1, days + 1):
        price = trend(start + day / 3)
        series.append({"day": day, "price": round(float(max(price, 0)), 2)})
    return series


def build_weather_cards(current_weather):
    base_temp = current_weather.get("temp", 27)
    humidity = current_weather.get("humidity", 55)
    rainfall = current_weather.get("rainfall", 0)
    cards = []
    icons = ["☀️", "🌤️", "⛅", "🌧️", "⛈️"]
    for offset in range(5):
        cards.append(
            {
                "label": (datetime.date.today() + datetime.timedelta(days=offset)).strftime("%a"),
                "icon": icons[offset % len(icons)],
                "avgTemp": round(base_temp + np.sin(offset) * 1.5, 1),
                "humidity": max(0, min(100, humidity + offset * 2)),
                "rainfall": round(max(0, rainfall - offset * 0.5), 1),
            }
        )
    return cards


def gather_metadata():
    crops = set(CROP_REQUIREMENTS.keys())
    if not PRICE_DATA.empty:
        crops.update(PRICE_DATA["commodity_name"].dropna().unique())
    curr_enc = RESOURCES.get("curr_encoder")
    if curr_enc:
        crops.update(curr_enc.keys())
    hist_enc = RESOURCES.get("hist_encoder")
    if hist_enc and "commodity_name" in hist_enc:
        crops.update(hist_enc["commodity_name"].keys())

    seasons = ["Kharif", "Rabi", "Whole Year"]
    prod_enc = RESOURCES.get("prod_encoder")
    if prod_enc and "Season" in prod_enc:
        seasons = list(prod_enc["Season"].keys())

    states = [
        {"name": state, "districts": sorted(districts)}
        for state, districts in sorted(INDIA_LOCATIONS.items())
    ]

    return {
        "crops": sorted(crops),
        "seasons": seasons,
        "states": states,
    }


def build_forecast_payload(payload):
    crop = payload.get("crop", "Wheat")
    state = payload.get("state")
    district = payload.get("district")
    season = payload.get("season")
    area = float(payload.get("area", 1.0))
    cost = float(payload.get("cost", 15000.0))
    rainfall = float(payload.get("rainfall", 100.0))
    pincode = payload.get("pincode")

    weather_query = pincode or district or state or "India"
    weather_mode = "zip" if pincode else "city"
    weather = fetch_weather(weather_query, weather_mode)

    soil_type = payload.get("soil_type", "Alluvial")
    if payload.get("soil_sample"):
        soil_type = payload["soil_sample"]

    current_month = datetime.date.today().month
    yield_tonnes = predict_yield(state, district, season, crop, area)
    price_per_q, price_source = get_hybrid_price(crop, state, district, rainfall)
    revenue = (yield_tonnes * 10) * price_per_q
    net_profit = revenue - cost
    feasible, message = check_feasibility(crop, weather["temp"], current_month, soil_type)
    alternatives = get_alternative_crops(weather["temp"], current_month, soil_type, crop)

    price_series = build_daily_forecast(crop)
    historical = build_historical_table(crop)
    price_summary = build_price_series(crop)
    weather_cards = build_weather_cards(weather)
    verdict = generate_conclusion(net_profit, feasible, crop, soil_type)

    return {
        "crop": crop,
        "state": state,
        "district": district,
        "season": season,
        "area": area,
        "metrics": {
            "yieldTonnes": round(yield_tonnes, 2),
            "pricePerQuintal": round(price_per_q, 2),
            "netProfit": round(net_profit, 2),
            "priceSource": price_source,
        },
        "feasible": feasible,
        "advice": message,
        "alternatives": alternatives,
        "verdict": verdict,
        "priceSeries": price_series,
        "marketWindows": price_summary,
        "historical": historical,
        "weather": {
            "location": weather.get("name"),
            "current": weather,
            "forecast": weather_cards,
        },
    }


@app.route("/api/metadata", methods=["GET"])
def api_metadata():
    return jsonify(gather_metadata())


@app.route("/api/soil", methods=["POST"])
@app.route("/predict_soil", methods=["POST"])
def api_soil():
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400
    file = request.files["file"]
    try:
        image = Image.open(io.BytesIO(file.read()))
    except Exception:
        return jsonify({"error": "Invalid image"}), 400
    soil_type = predict_soil_type(image)
    response = {"soil_type": soil_type}
    crop_name = request.form.get("crop") or request.args.get("crop")
    if crop_name:
        suitability = evaluate_soil_suitability(soil_type, crop_name)
        if suitability:
            response.update(suitability)
    return jsonify(response)


@app.route("/api/forecast", methods=["POST"])
@app.route("/predict_profit", methods=["POST"])
def api_forecast():
    try:
        payload = request.get_json(force=True)
    except Exception:
        return jsonify({"error": "Invalid JSON payload"}), 400
    result = build_forecast_payload(payload or {})
    result["status"] = "Profitable" if result["metrics"]["netProfit"] > 0 else "Loss"
    return jsonify(result)


if __name__ == "__main__":
    app.run(debug=DEBUG_MODE, port=PORT)