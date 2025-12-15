import streamlit as st
import pandas as pd
import numpy as np
from PIL import Image
import requests
import joblib
import datetime
import tensorflow as tf
import json
from tensorflow.keras.applications.mobilenet_v2 import preprocess_input
from metadata import CROP_REQUIREMENTS, INDIA_LOCATIONS

# --- CONFIGURATION & THEME ---
st.set_page_config(
    page_title="FarmEasy: Smart Agronomist",
    page_icon="🌾",
    layout="wide",
    initial_sidebar_state="collapsed"
)

# --- CUSTOM FARMING THEME (HIGH CONTRAST) ---
st.markdown("""
    <style>
    /* 1. Main Background */
    .stApp {
        background-color: #0B6623; /* Forest Green */
        background-image: linear-gradient(135deg, #F1F8E9 0%, #DCEDC8 100%);
    }

    /* 2. Typography - High Contrast for Readability */
    h1, h2, h3, h4, h5 {
        color: #004D40 !important; /* Deep Teal Green */
        font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
        font-weight: 800;
    }

    .stMarkdown p, .stText, label, div, span {
        color: #1B5E20 !important; /* Very Dark Green (Almost Black) for text */
        font-weight: 500;
        font-size: 16px;
    }

    /* 3. Card-like containers */
    div.stSelectbox, div.stTextInput, div.stNumberInput {
        background-color: #FFFFFF;
        padding: 10px;
        border-radius: 12px;
        box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        border: 1px solid #A5D6A7;
    }

    /* 4. Green Action Button */
    div.stButton > button {
        background-color: #2E7D32;
        color: white !important;
        border-radius: 12px;
        padding: 15px 28px;
        font-size: 20px;
        font-weight: bold;
        border: none;
        box-shadow: 0 4px 6px rgba(0,0,0,0.2);
        width: 100%;
    }
    div.stButton > button:hover {
        background-color: #1B5E20;
        transform: translateY(-2px);
        color: #FFD54F !important; /* Gold Text on Hover */
    }

    /* 5. Metrics styling */
    div[data-testid="stMetricValue"] {
        color: #1B5E20 !important;
        font-size: 36px !important;
        font-weight: 900;
    }
    div[data-testid="stMetricLabel"] {
        color: #33691E !important;
        font-size: 16px !important;
        font-weight: bold;
    }

    /* 6. Header Banner */
    .header-container {
        background-color: #FFFFFF;
        padding: 30px;
        border-radius: 20px;
        border-bottom: 8px solid #2E7D32;
        text-align: center;
        margin-bottom: 30px;
        box-shadow: 0 10px 20px rgba(0,0,0,0.15);
    }

    /* 7. Result Box Styling */
    .result-card {
        background-color: white;
        padding: 20px;
        border-radius: 15px;
        box-shadow: 0 4px 10px rgba(0,0,0,0.1);
        border-left: 5px solid #2E7D32;
        margin-bottom: 20px;
    }
    </style>
""", unsafe_allow_html=True)

# --- DATA: CROP REQUIREMENTS ---
# Moved to metadata.py



# --- 1. LOAD MODELS ---
@st.cache_resource
def load_resources():
    R = {}

    # A. Soil Model & Classes
    try:
        R['soil_model'] = tf.keras.models.load_model('soil_analysis_model.h5')
        with open('class_indices.json', 'r') as f:
            indices = json.load(f)
        R['soil_classes'] = [k for k, v in sorted(indices.items(), key=lambda item: item[1])]
    except:
        R['soil_model'] = None
        R['soil_classes'] = ['Alluvial', 'Black', 'Clay', 'Red']

    # B. Historical Price Model
    try:
        R['hist_price_model'] = joblib.load('price_model.pkl')
        R['hist_encoder'] = joblib.load('encoders.pkl')
    except:
        R['hist_price_model'], R['hist_encoder'] = None, None

    # C. Current MSP/Market Price Model
    try:
        R['curr_price_model'] = joblib.load('msp_model.pkl')
        R['curr_encoder'] = joblib.load('msp_encoder.pkl')
    except:
        R['curr_price_model'], R['curr_encoder'] = None, None

    # D. Production/Yield Model
    try:
        R['prod_model'] = joblib.load('production_model.pkl')
        R['prod_encoder'] = joblib.load('production_encoders.pkl')
    except:
        R['prod_model'], R['prod_encoder'] = None, None

    return R


R = load_resources()


# --- 2. HELPER FUNCTIONS ---

def predict_soil_type(image):
    if R['soil_model'] is None: return "Model Missing"
    img = image.resize((224, 224))
    img_array = np.array(img)
    img_array = preprocess_input(img_array)
    img_array = np.expand_dims(img_array, axis=0)
    pred = R['soil_model'].predict(img_array)
    return R['soil_classes'][np.argmax(pred)]


def fetch_weather(query, mode='city'):
    API_KEY = "e5687a4bb5cc13a4e7ac6f59ccc44383"
    url = "http://api.openweathermap.org/data/2.5/weather"
    params = {"q": query, "appid": "e5687a4bb5cc13a4e7ac6f59ccc44383", "units": "metric"} if mode != 'zip' else {
        "zip": f"{query},IN",
        "appid":"e5687a4bb5cc13a4e7ac6f59ccc44383",
        "units": "metric"}

    try:
        response = requests.get(url, params=params)
        data = response.json()
        if response.status_code == 200:
            rain = data.get("rain", {}).get("1h", 0)
            return {"temp": data["main"]["temp"], "rainfall": rain, "name": data.get("name", "Unknown")}
    except:
        pass
    return {"temp": 25, "rainfall": 0, "name": "Unknown"}


def predict_yield(state, district, year, season, crop, area):
    if R['prod_model'] is None: return 0.0
    try:
        enc = R['prod_encoder']
        s_code = enc['State_Name'].get(state, 0)
        d_code = enc['District_Name'].get(district, 0)
        seas_code = enc['Season'].get(season, 0)
        c_code = enc['Crop'].get(crop, 0)
        inputs = np.array([[s_code, d_code, year, seas_code, c_code, area]])
        return max(0, round(R['prod_model'].predict(inputs)[0], 2))
    except:
        return 0.0


def get_hybrid_price(crop, state, district, rainfall):
    p_hist, p_curr = 0.0, 0.0
    if R['hist_price_model']:
        try:
            enc = R['hist_encoder']
            c_key = 'commodity' if 'commodity' in enc else 'commodity_name'
            c_code = enc[c_key].get(crop, 0)
            s_code = enc['state_name'].get(state, 0)
            d_code = enc['district_name'].get(district, 0)
            now = datetime.date.today()
            p_hist = R['hist_price_model'].predict(np.array([[c_code, s_code, d_code, now.month, now.year]]))[0]
            if rainfall < 20:
                p_hist *= 1.05
            elif rainfall > 150:
                p_hist *= 1.10
        except:
            pass

    if R['curr_price_model']:
        try:
            enc = R['curr_encoder']
            c_code = enc.get(crop, 0)
            p_curr = R['curr_price_model'].predict(np.array([[c_code]]))[0]
        except:
            pass

    if p_hist > 0 and p_curr > 0:
        return round((p_hist + p_curr) / 2, 2), "Hybrid (Historical + MSP)"
    elif p_curr > 0:
        return round(p_curr, 2), "MSP/Market (Current Data)"
    elif p_hist > 0:
        return round(p_hist, 2), "Historical Trend"
    return 2000.00, "Fallback Estimate"


def check_feasibility(crop, current_temp, current_month, detected_soil):
    req = CROP_REQUIREMENTS.get(crop)
    if not req: return True, "No specific advisories."
    issues = []

    # 1. Check Season
    if current_month not in req['sowing_months']:
        issues.append(f"❌ **Wrong Season:** Best months are {req['sowing_months']}. Current: {current_month}.")

    # 2. Check Temperature
    if current_temp < req['min_temp']:
        issues.append(f"❄️ **Too Cold:** Needs min {req['min_temp']}°C. Current: {current_temp}°C.")
    elif current_temp > req['max_temp']:
        issues.append(f"🔥 **Too Hot:** Max {req['max_temp']}°C. Current: {current_temp}°C.")

    # 3. Check Soil
    soil_match = False
    for suitable_soil in req['soil_types']:
        if suitable_soil.lower() in detected_soil.lower():
            soil_match = True
            break
    if not soil_match:
        issues.append(f"⚠️ **Soil Mismatch:** {crop} prefers {req['soil_types']}, but you have **{detected_soil}**.")

    if issues:
        return False, "  \n".join(issues) + f"  \n💡 **Advice:** {req['advice']}"
    return True, "✅ **All Conditions (Soil, Temp, Season) look great!** " + req['advice']


def get_alternative_crops(current_temp, current_month, detected_soil, ignored_crop):
    """
    Finds crops that match current Season AND Soil AND Temperature.
    """
    recommendations = []
    for crop, req in CROP_REQUIREMENTS.items():
        if crop == ignored_crop: continue
        season_match = current_month in req['sowing_months']
        temp_match = req['min_temp'] <= current_temp <= req['max_temp']
        soil_match = any(s.lower() in detected_soil.lower() for s in req['soil_types'])
        if season_match and temp_match and soil_match:
            recommendations.append(crop)
    return recommendations


def generate_conclusion(profit, is_feasible, crop_name, soil_type):
    """Generates a human-readable final verdict."""
    if profit > 0 and is_feasible:
        return f"🌟 **Highly Recommended:** Cultivating **{crop_name}** in **{soil_type}** right now is a fantastic choice! You are projected to make a **healthy profit** with low agronomic risk."
    elif profit > 0 and not is_feasible:
        return f"⚠️ **High Risk / High Reward:** While **{crop_name}** looks profitable on paper, the environmental conditions (Season/Soil) are **NOT ideal**. You risk crop failure despite good market prices. Proceed with extreme caution."
    elif profit < 0:
        return f"⛔ **Not Recommended:** Growing **{crop_name}** is projected to result in a **financial loss**. The costs outweigh the expected revenue. Please check the alternatives below."
    return "ℹ️ **Neutral:** The outcome is uncertain. Check input costs and local conditions."


# --- 3. UI LAYOUT ---
st.markdown("<div class='header-container'><h1>🌾 FarmEasy</h1><p>Ultimate Smart Farming Companion</p></div>",
            unsafe_allow_html=True)

col1, col2 = st.columns([1, 1.2], gap="large")

with col1:
    st.markdown("### 🚜 Farm Details")

    with st.container():
        st.markdown("##### 📍 Location")
        pincode = st.text_input("Pincode (Optional)", placeholder="e.g. 522503", help="For precise local weather")
        state = st.selectbox("State", sorted(list(INDIA_LOCATIONS.keys())), index=None, placeholder="Select State...")
        district_list = sorted(INDIA_LOCATIONS[state]) if state else []
        district = st.selectbox("District", district_list, index=None, placeholder="Select District...")

    st.markdown("<br>", unsafe_allow_html=True)

    with st.container():
        st.markdown("##### 🌱 Crop Selection")
        season_options = ["Kharif", "Rabi", "Whole Year"]
        if R['prod_encoder']: season_options = list(R['prod_encoder']['Season'].keys())
        season = st.selectbox("Season", season_options, index=None, placeholder="Select Season...")

        crop_options = ["Wheat", "Rice", "Cotton", "Maize", "Sugarcane"]
        if R['curr_encoder']:
            crop_options = list(R['curr_encoder'].keys())
        elif R['hist_encoder']:
            if 'commodity' in R['hist_encoder']: crop_options = list(R['hist_encoder']['commodity'].keys())

        crop_name = st.selectbox("Crop", crop_options, index=None, placeholder="Select Crop...")

        c1, c2 = st.columns(2)
        with c1:
            acres = st.number_input("Area (Acres)", min_value=0.1, value=1.0)
        with c2:
            cost_input = st.number_input("Est. Cost (₹)", value=15000, step=500)

    st.markdown("<br>", unsafe_allow_html=True)

    with st.container():
        st.markdown("##### 📸 Soil Analysis")
        uploaded_file = st.file_uploader("Upload Soil Photo", type=["jpg", "png"])

with col2:
    st.markdown("### 📊 Smart Analysis")

    if st.button("🚀 Analyze & Predict Profit"):
        if not (uploaded_file and crop_name and season):
            st.warning("⚠️ Please fill all fields (Crop, Season) and upload a soil image.")
        elif not pincode and not (state and district):
            st.warning("⚠️ Please provide location (Pincode OR State/District).")
        else:
            with st.spinner("Analyzing Soil & Weather..."):
                # A. Soil
                image = Image.open(uploaded_file)
                st.image(image, width=300, caption="Uploaded Sample")
                soil_type = predict_soil_type(image)

                # B. Weather
                if pincode:
                    weather = fetch_weather(pincode, mode='zip')
                    loc_label = f"Pincode {pincode} ({weather['name']})"
                else:
                    weather = fetch_weather(district, mode='city')
                    loc_label = district

                s_val = state if state else ""
                d_val = district if district else ""

                # C. Logic & Feasibility
                current_month = datetime.date.today().month
                is_feasible, message = check_feasibility(crop_name, weather['temp'], current_month, soil_type)

                # D. Predictions
                year = datetime.date.today().year
                yield_tonnes = predict_yield(s_val, d_val, year, season, crop_name, acres)
                yield_quintals = yield_tonnes * 10
                price_per_q, price_source = get_hybrid_price(crop_name, s_val, d_val, weather['rainfall'])
                revenue = yield_quintals * price_per_q
                net_profit = revenue - cost_input

                final_verdict = generate_conclusion(net_profit, is_feasible, crop_name, soil_type)

            # --- DISPLAY RESULTS ---

            # Environment Box
            st.markdown(f"""
            <div class='result-card'>
                <h4>🌍 Detected Environment</h4>
                <p><b>Location:</b> {loc_label} <br>
                <b>Weather:</b> {weather['temp']}°C, {weather['rainfall']}mm Rain <br>
                <b>Soil Type:</b> {soil_type}</p>
            </div>
            """, unsafe_allow_html=True)

            if is_feasible:
                st.success(message)
            else:
                st.error(message)
                alternatives = get_alternative_crops(weather['temp'], current_month, soil_type, crop_name)
                if alternatives:
                    st.info(f"💡 **Better Alternatives:** " + ", ".join(alternatives))
                else:
                    st.warning("⚠️ No perfect matches found for current conditions.")

            st.markdown("---")

            # Financial Metrics with clear logic display
            st.markdown("#### 💰 Financial Projection")
            m1, m2, m3 = st.columns(3)
            m1.metric("Predicted Yield", f"{yield_tonnes} T")
            m2.metric("Market Price", f"₹{price_per_q}/Q")
            m3.metric("Net Profit", f"₹{int(net_profit)}", delta="High Profit" if net_profit > 50000 else None)

            # Explicit Pricing Logic Display
            st.info(f"ℹ️ **Pricing Logic Used:** {price_source}")

            # Final Conclusion
            st.markdown("---")
            st.subheader("📝 Final Verdict")
            st.markdown(f"> {final_verdict}")

            if net_profit > 0 and is_feasible:
                st.balloons()