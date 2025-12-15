import streamlit as st
import pandas as pd
import numpy as np
from PIL import Image
import requests
import joblib
import datetime
import tensorflow as tf

# --- CONFIGURATION ---
st.set_page_config(page_title="FarmEasy: Ultimate Profit Predictor", layout="wide")

# --- DATA: INDIAN STATES & DISTRICTS ---
INDIA_LOCATIONS = {
    "Andhra Pradesh": ["Anantapur", "Chittoor", "East Godavari", "Guntur", "Krishna", "Kurnool", "Prakasam",
                       "Srikakulam", "Visakhapatnam", "West Godavari", "YSR Kadapa", "Amaravati"],
    "Arunachal Pradesh": ["Tawang", "West Kameng", "East Kameng", "Papum Pare", "Kurung Kumey", "Kra Daadi",
                          "Lower Subansiri", "Upper Subansiri"],
    "Assam": ["Baksa", "Barpeta", "Biswanath", "Bongaigaon", "Cachar", "Charaideo", "Chirang", "Darrang", "Dhemaji",
              "Dhubri", "Dibrugarh", "Guwahati", "Jorhat"],
    "Bihar": ["Araria", "Arwal", "Aurangabad", "Banka", "Begusarai", "Bhagalpur", "Bhojpur", "Buxar", "Darbhanga",
              "Gaya", "Patna", "Muzaffarpur"],
    "Chhattisgarh": ["Balod", "Bastar", "Bilaspur", "Dantewada", "Dhamtari", "Durg", "Gariaband", "Janjgir-Champa",
                     "Raipur", "Rajnandgaon"],
    "Goa": ["North Goa", "South Goa"],
    "Gujarat": ["Ahmedabad", "Amreli", "Anand", "Bharuch", "Bhavnagar", "Botad", "Chhota Udaipur", "Dahod",
                "Gandhinagar", "Jamnagar", "Junagadh", "Kutch", "Morbi", "Rajkot", "Surat", "Vadodara"],
    "Haryana": ["Ambala", "Bhiwani", "Charkhi Dadri", "Faridabad", "Fatehabad", "Gurugram", "Hisar", "Jhajjar", "Jind",
                "Kaithal", "Karnal", "Panipat", "Rohtak"],
    "Himachal Pradesh": ["Bilaspur", "Chamba", "Hamirpur", "Kangra", "Kinnaur", "Kullu", "Lahaul and Spiti", "Mandi",
                         "Shimla", "Sirmaur", "Solan", "Una"],
    "Jharkhand": ["Bokaro", "Chatra", "Deoghar", "Dhanbad", "Dumka", "East Singhbhum", "Garhwa", "Giridih", "Godda",
                  "Gumla", "Hazaribagh", "Jamtara", "Ranchi"],
    "Karnataka": ["Bagalkot", "Ballari", "Belagavi", "Bengaluru Rural", "Bengaluru Urban", "Bidar", "Chamarajanagar",
                  "Chikkamagaluru", "Chitradurga", "Dakshina Kannada", "Davanagere", "Dharwad", "Hassan", "Mysuru",
                  "Udupi"],
    "Kerala": ["Alappuzha", "Ernakulam", "Idukki", "Kannur", "Kasaragod", "Kollam", "Kottayam", "Kozhikode",
               "Malappuram", "Palakkad", "Pathanamthitta", "Thiruvananthapuram", "Thrissur", "Wayanad"],
    "Madhya Pradesh": ["Agar Malwa", "Alirajpur", "Anuppur", "Ashoknagar", "Balaghat", "Barwani", "Betul", "Bhind",
                       "Bhopal", "Burhanpur", "Chhatarpur", "Chhindwara", "Damoh", "Datia", "Dewas", "Dhar", "Gwalior",
                       "Indore", "Jabalpur", "Ujjain"],
    "Maharashtra": ["Ahmednagar", "Akola", "Amravati", "Aurangabad", "Beed", "Bhandara", "Buldhana", "Chandrapur",
                    "Dhule", "Gadchiroli", "Gondia", "Hingoli", "Jalgaon", "Jalna", "Kolhapur", "Latur", "Mumbai City",
                    "Mumbai Suburban", "Nagpur", "Nanded", "Nandurbar", "Nashik", "Osmanabad", "Palghar", "Parbhani",
                    "Pune", "Raigad", "Ratnagiri", "Sangli", "Satara", "Sindhudurg", "Solapur", "Thane", "Wardha",
                    "Washim", "Yavatmal"],
    "Manipur": ["Bishnupur", "Chandel", "Churachandpur", "Imphal East", "Imphal West", "Jiribam"],
    "Meghalaya": ["East Garo Hills", "East Jaintia Hills", "East Khasi Hills", "North Garo Hills", "Ri Bhoi",
                  "South Garo Hills", "South West Garo Hills", "South West Khasi Hills", "West Garo Hills",
                  "West Jaintia Hills", "West Jaintia Hills"],
    "Mizoram": ["Aizawl", "Champhai", "Kolasib", "Lawngtlai", "Lunglei"],
    "Nagaland": ["Dimapur", "Kiphire", "Kohima", "Longleng", "Mokokchung", "Mon"],
    "Odisha": ["Angul", "Balangir", "Balasore", "Bargarh", "Bhadrak", "Boudh", "Cuttack", "Deogarh", "Dhenkanal",
               "Gajapati", "Ganjam", "Jagatsinghpur", "Jajpur", "Jharsuguda", "Kalahandi", "Kandhamal", "Kendrapara",
               "Kendujhar", "Khordha", "Koraput", "Malkangiri", "Mayurbhanj", "Nabarangpur", "Nayagarh", "Nuapada",
               "Puri", "Rayagada", "Sambalpur", "Subarnapur", "Sundargarh"],
    "Punjab": ["Amritsar", "Barnala", "Bathinda", "Faridkot", "Fatehgarh Sahib", "Fazilka", "Ferozepur", "Gurdaspur",
               "Hoshiarpur", "Jalandhar", "Kapurthala", "Ludhiana", "Mansa", "Moga", "Muktsar", "Pathankot", "Patiala",
               "Rupnagar", "Sahibzada Ajit Singh Nagar", "Sangrur", "Shahid Bhagat Singh Nagar", "Sri Muktsar Sahib",
               "Tarn Taran"],
    "Rajasthan": ["Ajmer", "Alwar", "Banswara", "Baran", "Barmer", "Bharatpur", "Bhilwara", "Bikaner", "Bundi",
                  "Chittorgarh", "Churu", "Dausa", "Dholpur", "Dungarpur", "Hanumangarh", "Jaipur", "Jaisalmer",
                  "Jalore", "Jhalawar", "Jhunjhunu", "Jodhpur", "Karauli", "Kota", "Nagaur", "Pali", "Pratapgarh",
                  "Rajsamand", "Sawai Madhopur", "Sikar", "Sirohi", "Sri Ganganagar", "Tonk", "Udaipur"],
    "Sikkim": ["East Sikkim", "North Sikkim", "South Sikkim", "West Sikkim"],
    "Tamil Nadu": ["Ariyalur", "Chengalpattu", "Chennai", "Coimbatore", "Cuddalore", "Dharmapuri", "Dindigul", "Erode",
                   "Kallakurichi", "Kanchipuram", "Kanyakumari", "Karur", "Krishnagiri", "Madurai", "Nagapattinam",
                   "Namakkal", "Nilgiris", "Perambalur", "Pudukkottai", "Ramanathapuram", "Ranipet", "Salem",
                   "Sivaganga", "Tenkasi", "Thanjavur", "Theni", "Thoothukudi", "Tiruchirappalli", "Tirunelveli",
                   "Tirupathur", "Tiruppur", "Tiruvallur", "Tiruvannamalai", "Tiruvarur", "Vellore", "Viluppuram",
                   "Virudhunagar"],
    "Telangana": ["Adilabad", "Bhadradri Kothagudem", "Hyderabad", "Jagtial", "Jangaon", "Jayashankar Bhupalpally",
                  "Jogulamba Gadwal", "Kamareddy", "Karimnagar", "Khammam", "Kumuram Bheem", "Mahabubabad",
                  "Mahabubnagar", "Mancherial", "Medak", "Medchal", "Nagarkurnool", "Nalgonda", "Nirmal", "Nizamabad",
                  "Peddapalli", "Rajanna Sircilla", "Rangareddy", "Sangareddy", "Siddipet", "Suryapet", "Vikarabad",
                  "Wanaparthy", "Warangal (Rural)", "Warangal (Urban)", "Yadadri Bhuvanagiri"],
    "Tripura": ["Dhalai", "Gomati", "Khowai", "North Tripura", "Sepahijala", "South Tripura", "Unakoti",
                "West Tripura"],
    "Uttar Pradesh": ["Agra", "Aligarh", "Ambedkar Nagar", "Amethi", "Amroha", "Auraiya", "Ayodhya", "Azamgarh",
                      "Baghpat", "Bahraich", "Ballia", "Balrampur", "Banda", "Barabanki", "Bareilly", "Basti",
                      "Bhadohi", "Bijnor", "Budaun", "Bulandshahr", "Chandauli", "Chitrakoot", "Deoria", "Etah",
                      "Etawah", "Farrukhabad", "Fatehpur", "Firozabad", "Gautam Buddha Nagar", "Ghaziabad", "Ghazipur",
                      "Gonda", "Gorakhpur", "Hamirpur", "Hapur", "Hardoi", "Hathras", "Jalaun", "Jaunpur", "Jhansi",
                      "Kannauj", "Kanpur Dehat", "Kanpur Nagar", "Kasganj", "Kaushambi", "Kheri", "Kushinagar",
                      "Lalitpur", "Lucknow", "Maharajganj", "Mahoba", "Mainpuri", "Mathura", "Mau", "Meerut",
                      "Mirzapur", "Moradabad", "Muzaffarnagar", "Pilibhit", "Pratapgarh", "Prayagraj", "Raebareli",
                      "Rampur", "Saharanpur", "Sambhal", "Sant Kabir Nagar", "Shahjahanpur", "Shamli", "Shravasti",
                      "Siddharthnagar", "Sitapur", "Sonbhadra", "Sultanpur", "Unnao", "Varanasi"],
    "Uttarakhand": ["Almora", "Bageshwar", "Chamoli", "Champawat", "Dehradun", "Haridwar", "Nainital", "Pauri Garhwal",
                    "Pithoragarh", "Rudraprayag", "Tehri Garhwal", "Udham Singh Nagar", "Uttarkashi"],
    "West Bengal": ["Alipurduar", "Bankura", "Birbhum", "Cooch Behar", "Dakshin Dinajpur", "Darjeeling", "Hooghly",
                    "Howrah", "Jalpaiguri", "Jhargram", "Kalimpong", "Kolkata", "Malda", "Murshidabad", "Nadia",
                    "North 24 Parganas", "Paschim Bardhaman", "Paschim Medinipur", "Purba Bardhaman", "Purba Medinipur",
                    "Purulia", "South 24 Parganas", "Uttar Dinajpur"]
}


# --- 1. LOAD ALL 4 SAVED MODELS ---
@st.cache_resource
def load_resources():
    R = {}

    # A. Soil Model (CNN)
    try:
        R['soil_model'] = tf.keras.models.load_model('soil_analysis_model.h5')
    except:
        R['soil_model'] = None

    # B. Historical Price Model (10 Years Data)
    try:
        R['hist_price_model'] = joblib.load('price_model.pkl')
        R['hist_encoder'] = joblib.load('encoders.pkl')
    except:
        R['hist_price_model'] = None
        R['hist_encoder'] = None

    # C. Current MSP/Market Price Model (NEW)
    try:
        R['curr_price_model'] = joblib.load('msp_model.pkl')
        R['curr_encoder'] = joblib.load('msp_encoder.pkl')
    except:
        R['curr_price_model'] = None
        R['curr_encoder'] = None

    # D. Production/Yield Model
    try:
        R['prod_model'] = joblib.load('production_model.pkl')
        R['prod_encoder'] = joblib.load('production_encoders.pkl')
    except:
        R['prod_model'] = None
        R['prod_encoder'] = None

    return R


# Load resources
R = load_resources()

# Soil Classes
SOIL_CLASSES = ['Alluvial', 'Black', 'Clay', 'Red']


# --- 2. HELPER FUNCTIONS ---

def predict_soil_type(image):
    if R['soil_model'] is None: return "Model Missing"
    img = image.resize((224, 224))
    img_array = np.array(img) / 255.0
    img_array = np.expand_dims(img_array, axis=0)
    pred = R['soil_model'].predict(img_array)
    return SOIL_CLASSES[np.argmax(pred)]


def fetch_weather(location):
    API_KEY = "e5687a4bb5cc13a4e7ac6f59ccc44383"
    url = "http://api.openweathermap.org/data/2.5/weather"
    params = {"q": location, "appid": "e5687a4bb5cc13a4e7ac6f59ccc44383", "units": "metric"}
    try:
        response = requests.get(url, params=params)
        data = response.json()
        if response.status_code == 200:
            rain = data.get("rain", {}).get("1h", 0)
            return {"temp": data["main"]["temp"], "rainfall": rain}
    except:
        pass
    return {"temp": 25, "rainfall": 0}


def predict_yield(state, district, year, season, crop, area):
    """ Predicts Total Yield in Tonnes using Production Model """
    if R['prod_model'] is None: return 0.0
    try:
        # Encode inputs (Production model uses Title Case usually)
        enc = R['prod_encoder']
        s_code = enc['State_Name'].get(state, 0)
        d_code = enc['District_Name'].get(district, 0)
        seas_code = enc['Season'].get(season, 0)
        c_code = enc['Crop'].get(crop, 0)

        inputs = np.array([[s_code, d_code, year, seas_code, c_code, area]])
        yield_val = R['prod_model'].predict(inputs)[0]
        return max(0, round(yield_val, 2))
    except:
        return 0.0


def get_hybrid_price(crop, state, district, rainfall):
    """
    Combines Historical Trend + Current MSP for best price estimate.
    """
    # 1. Historical Prediction (10 Years Data)
    p_hist = 0.0
    if R['hist_price_model']:
        try:
            enc = R['hist_encoder']
            # Keys might vary based on your CSV ('commodity' vs 'commodity_name')
            c_code = enc.get('commodity', {}).get(crop, 0) or enc.get('commodity_name', {}).get(crop, 0)
            s_code = enc.get('state_name', {}).get(state, 0)
            d_code = enc.get('district_name', {}).get(district, 0)

            now = datetime.date.today()
            inputs = np.array([[c_code, s_code, d_code, now.month, now.year]])
            p_hist = R['hist_price_model'].predict(inputs)[0]

            # Weather adjustment on historical data
            if rainfall < 20:
                p_hist *= 1.05
            elif rainfall > 150:
                p_hist *= 1.10
        except:
            p_hist = 0.0

    # 2. Current Market/MSP Prediction (Using NEW MSP Model)
    p_curr = 0.0
    if R['curr_price_model']:
        try:
            enc = R['curr_encoder']
            # Simple lookup: Crop -> Price
            c_code = enc.get(crop, 0)
            p_curr = R['curr_price_model'].predict(np.array([[c_code]]))[0]
        except:
            p_curr = 0.0

    # 3. Hybrid Logic
    # If we have both, we take the Average.
    if p_hist > 0 and p_curr > 0:
        final_price = (p_hist + p_curr) / 2
        source = "Hybrid (History + Current MSP)"
    elif p_curr > 0:
        final_price = p_curr
        source = "Current Market Data (MSP)"
    elif p_hist > 0:
        final_price = p_hist
        source = "Historical Trend"
    else:
        final_price = 2000.00
        source = "Fallback Estimate"

    return round(final_price, 2), source


# --- 3. UI LAYOUT ---
st.title("🌱 FarmEasy: Ultimate Profit Predictor")

col1, col2 = st.columns([1, 2])

with col1:
    st.header("1. Farm Details")

    # Location
    state_list = sorted(list(INDIA_LOCATIONS.keys()))
    state = st.selectbox("Select State", state_list)
    district_list = sorted(INDIA_LOCATIONS[state])
    district = st.selectbox("Select District", district_list)

    # Season & Crop
    # Try to populate season from encoder
    if R['prod_encoder']:
        season_options = list(R['prod_encoder']['Season'].keys())
    else:
        season_options = ["Kharif", "Rabi", "Whole Year"]
    season = st.selectbox("Select Season", season_options)

    # Populate Crops (Prioritize MSP list as it's most current)
    crop_options = ["Wheat", "Rice", "Cotton", "Maize", "Sugarcane"]  # Default

    if R['curr_encoder']:
        crop_options = list(R['curr_encoder'].keys())
    elif R['hist_encoder']:
        if 'commodity' in R['hist_encoder']:
            crop_options = list(R['hist_encoder']['commodity'].keys())
        elif 'commodity_name' in R['hist_encoder']:
            crop_options = list(R['hist_encoder']['commodity_name'].keys())

    crop_name = st.selectbox("Select Crop", crop_options)

    acres = st.number_input("Area (Acres)", min_value=0.1, value=1.0)

    st.markdown("---")
    cost_input = st.number_input("Total Farming Cost (₹)", value=15000,
                                 help="Enter total expense for seeds, fertilizer, labor, etc.")

    st.header("2. Soil Image")
    uploaded_file = st.file_uploader("Upload Soil Photo", type=["jpg", "png"])

with col2:
    st.header("3. AI Analysis Results")

    if st.button("Predict Profit"):
        if uploaded_file:
            # A. Soil
            image = Image.open(uploaded_file)
            st.image(image, width=200)
            soil_type = predict_soil_type(image)
            st.success(f"Detected Soil: **{soil_type}**")

            # B. Weather
            weather = fetch_weather(district)
            st.info(f"Weather in {district}: {weather['temp']}°C, Rain: {weather['rainfall']}mm")

            # C. Yield Prediction
            year = datetime.date.today().year
            yield_tonnes = predict_yield(state, district, year, season, crop_name, acres)
            yield_quintals = yield_tonnes * 10  # Convert to Quintal

            # D. Hybrid Price Prediction
            price_per_q, price_source = get_hybrid_price(crop_name, state, district, weather['rainfall'])

            # E. Profit Calculation
            revenue = yield_quintals * price_per_q
            net_profit = revenue - cost_input

            # F. Display
            st.markdown("---")
            m1, m2, m3 = st.columns(3)
            m1.metric("Predicted Yield", f"{yield_tonnes} Tonnes")
            m2.metric("Predicted Price", f"₹{price_per_q}/Q")
            m3.metric("Net Profit", f"₹{int(net_profit)}")

            st.caption(f"Price Logic Used: {price_source}")

            if net_profit > 0:
                st.balloons()
                st.success("✅ Profitable Venture!")
            else:
                st.error("⚠️ Projected Loss. High costs or low yield.")
        else:
            st.warning("Please upload a soil image first.")