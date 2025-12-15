import streamlit as st
import pandas as pd
import numpy as np
from PIL import Image
import requests
import joblib
import datetime
import tensorflow as tf
import json
# NEW IMPORT for correct soil processing
from tensorflow.keras.applications.mobilenet_v2 import preprocess_input

# --- CONFIGURATION ---
st.set_page_config(page_title="FarmEasy: Ultimate Profit Predictor", layout="wide")

# --- DATA: CROP REQUIREMENTS ---
CROP_REQUIREMENTS = {
    "Cotton": {
        "sowing_months": [5, 6, 7],
        "min_temp": 21, "max_temp": 35,
        "soil_types": ["Black", "Alluvial", "Red"],
        "advice": "Cotton requires warm days. Best sown in Kharif. Thrives in Black Soil."
    },
    "Wheat": {
        "sowing_months": [10, 11, 12],
        "min_temp": 10, "max_temp": 25,
        "soil_types": ["Alluvial", "Clay", "Black"],
        "advice": "Wheat is a cool-season crop. Avoid growing in very hot regions."
    },
    "Rice": {
        "sowing_months": [6, 7, 8],
        "min_temp": 20, "max_temp": 38,
        "soil_types": ["Clay", "Alluvial"],
        "advice": "Needs heavy water/rainfall. Clay soil is best to hold water."
    },
    "Maize": {
        "sowing_months": [1, 2, 6, 7, 10],
        "min_temp": 18, "max_temp": 30,
        "soil_types": ["Alluvial", "Red", "Black"],
        "advice": "Versatile crop but sensitive to waterlogging."
    },
    "Sugarcane": {
        "sowing_months": [1, 2, 3, 10, 11],
        "min_temp": 20, "max_temp": 35,
        "soil_types": ["Alluvial", "Black", "Clay"],
        "advice": "Long duration crop. Needs deep, rich soil."
    }
}

# --- DATA: LOCATIONS ---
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
    params = {"q": query, "appid": "e5687a4bb5cc13a4e7ac6f59ccc44383", "units": "metric"} if mode != 'zip' else {"zip": f"{query},IN",
                                                                                      "appid": "e5687a4bb5cc13a4e7ac6f59ccc44383",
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
        # Handle cases where state/district might be None or Empty strings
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
            c_code = R['curr_encoder'].get(crop, 0)
            p_curr = R['curr_price_model'].predict(np.array([[c_code]]))[0]
        except:
            pass

    if p_hist > 0 and p_curr > 0:
        return round((p_hist + p_curr) / 2, 2), "Hybrid"
    elif p_curr > 0:
        return round(p_curr, 2), "MSP/Market"
    elif p_hist > 0:
        return round(p_hist, 2), "Historical"
    return 2000.00, "Fallback"


def check_feasibility(crop, current_temp, current_month, detected_soil):
    req = CROP_REQUIREMENTS.get(crop)
    if not req: return True, "No specific advisories."
    issues = []
    if current_month not in req['sowing_months']:
        issues.append(f"❌ **Wrong Season:** Best months are {req['sowing_months']}. Current: {current_month}.")
    if current_temp < req['min_temp']:
        issues.append(f"❄️ **Too Cold:** Needs min {req['min_temp']}°C. Current: {current_temp}°C.")
    elif current_temp > req['max_temp']:
        issues.append(f"🔥 **Too Hot:** Max {req['max_temp']}°C. Current: {current_temp}°C.")

    soil_match = False
    for suitable_soil in req['soil_types']:
        if suitable_soil.lower() in detected_soil.lower():
            soil_match = True
            break
    if not soil_match:
        issues.append(f"⚠️ **Soil Mismatch:** {crop} prefers {req['soil_types']}, but you have **{detected_soil}**.")

    if issues: return False, "  \n".join(issues) + f"  \n💡 **Advice:** {req['advice']}"
    return True, "✅ **Conditions look great!** " + req['advice']


# --- 3. UI LAYOUT ---
st.title("🌱 FarmEasy: Ultimate Profit Predictor")
col1, col2 = st.columns([1, 2])

with col1:
    st.header("1. Farm Details")

    st.markdown("##### 📍 Location Details")
    pincode = st.text_input("Pincode (Optional)", placeholder="e.g. 522503", help="For precise weather detection.")

    # --- UPDATED DROPDOWNS: NO DEFAULT SELECTION ---
    state = st.selectbox("State", sorted(list(INDIA_LOCATIONS.keys())), index=None, placeholder="Select State...")

    # District depends on State. Show empty list if State is not selected.
    district_list = sorted(INDIA_LOCATIONS[state]) if state else []
    district = st.selectbox("District", district_list, index=None, placeholder="Select District...")

    st.markdown("---")

    # Season & Crop
    season_options = ["Kharif", "Rabi", "Whole Year"]
    if R['prod_encoder']: season_options = list(R['prod_encoder']['Season'].keys())
    season = st.selectbox("Select Season", season_options, index=None, placeholder="Select Season...")

    crop_options = ["Wheat", "Rice", "Cotton", "Maize", "Sugarcane"]
    if R['curr_encoder']:
        crop_options = list(R['curr_encoder'].keys())
    elif R['hist_encoder']:
        if 'commodity' in R['hist_encoder']: crop_options = list(R['hist_encoder']['commodity'].keys())

    crop_name = st.selectbox("Select Crop", crop_options, index=None, placeholder="Select Crop...")

    acres = st.number_input("Area (Acres)", min_value=0.1, value=1.0)
    st.markdown("---")
    cost_input = st.number_input("Total Farming Cost (₹)", value=15000)

    st.header("2. Soil Image")
    uploaded_file = st.file_uploader("Upload Soil Photo", type=["jpg", "png"])

with col2:
    st.header("3. Smart Analysis")
    if st.button("Analyze & Predict"):
        # Validation: Ensure critical inputs are selected
        if not (uploaded_file and crop_name and season):
            st.warning("⚠️ Please select all fields (Crop, Season) and upload a Soil Image.")
        elif not pincode and not (state and district):
            st.warning("⚠️ Please enter a Pincode OR select State/District.")
        else:
            # A. Soil
            image = Image.open(uploaded_file)
            st.image(image, width=200)
            soil_type = predict_soil_type(image)
            st.success(f"Detected Soil: **{soil_type}**")

            # B. Weather
            if pincode:
                weather = fetch_weather(pincode, mode='zip')
                loc_label = f"Pincode {pincode} ({weather['name']})"
            else:
                # Fallback to selected district if pincode is empty
                weather = fetch_weather(district, mode='city')
                loc_label = district

            st.info(f"Weather at **{loc_label}**: {weather['temp']}°C, Rain: {weather['rainfall']}mm")

            # C. Feasibility
            current_month = datetime.date.today().month
            is_feasible, message = check_feasibility(crop_name, weather['temp'], current_month, soil_type)
            st.subheader("⚠️ Feasibility Report")
            if is_feasible:
                st.success(message)
            else:
                st.error(message)

            # D. Predictions
            year = datetime.date.today().year
            # Use 0 or empty string safe defaults if state/district are None (e.g. only Pincode used)
            s_val = state if state else ""
            d_val = district if district else ""

            yield_tonnes = predict_yield(s_val, d_val, year, season, crop_name, acres)
            yield_quintals = yield_tonnes * 10

            price_per_q, price_source = get_hybrid_price(crop_name, s_val, d_val, weather['rainfall'])
            revenue = yield_quintals * price_per_q
            net_profit = revenue - cost_input

            # E. Results
            st.markdown("---")
            m1, m2, m3 = st.columns(3)
            m1.metric("Predicted Yield", f"{yield_tonnes} Tonnes")
            m2.metric("Hybrid Price", f"₹{price_per_q}/Q")
            m3.metric("Net Profit", f"₹{int(net_profit)}")
            st.caption(f"Price Source: {price_source}")

            if net_profit > 0 and is_feasible:
                st.balloons()
                st.success("✅ Excellent Opportunity!")
            elif net_profit > 0:
                st.warning("💰 Profitable on paper, but High Agronomic Risk.")
            else:
                st.error("📉 Projected Loss.")