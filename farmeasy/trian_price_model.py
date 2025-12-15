import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestRegressor
import joblib

# --- CONFIGURATION ---
csv_path = "crop_production.csv"  # Ensure this matches your file name

# 1. Load Data
try:
    df = pd.read_csv(csv_path)
    # Clean column names (remove spaces, make lowercase)
    df.columns = df.columns.str.strip().str.title()
    print("Columns found:", df.columns.tolist())
except FileNotFoundError:
    raise ValueError(f"File not found at: {csv_path}")

# 2. Data Cleaning
print("Cleaning Data...")

# Drop rows where 'Production' is missing (Target variable cannot be NaN)
df = df.dropna(subset=['Production'])

# 3. Encode Text Columns
# We need to turn text (e.g., "Kharif", "Rice") into numbers
encoders = {}
categorical_cols = ['State_Name', 'District_Name', 'Season', 'Crop']

for col in categorical_cols:
    df[col] = df[col].astype('category')
    # Create a dictionary mapping: { 'Andhra Pradesh': 0, 'Arunachal Pradesh': 1 ... }
    encoders[col] = dict(enumerate(df[col].cat.categories))
    # Transform the column to numbers
    df[col] = df[col].cat.codes

# 4. Define Features (X) and Target (y)
# Features: Location, Time, Crop Type, and Farm Size (Area)
X = df[['State_Name', 'District_Name', 'Crop_Year', 'Season', 'Crop', 'Area']]

# Target: We are predicting 'Production' (Amount of crop grown)
y = df['Production']

# 5. Train Model
print(f"Training on {len(df)} rows...")
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

# Using Random Forest
model = RandomForestRegressor(n_estimators=100, random_state=42, n_jobs=-1) # n_jobs=-1 uses all CPU cores
model.fit(X_train, y_train)

# 6. Evaluation
score = model.score(X_test, y_test)
print(f"Model Trained! Accuracy (R^2 Score): {score:.2f}")

# 7. Save Model & Encoders
joblib.dump(model, 'production_model.pkl')

# Save the encoders so the App can translate "Rice" -> 45
lookup_encoders = {}
for col in categorical_cols:
    # Flip dictionary to: { 'Andhra Pradesh': 0 } -> { 0: 'Andhra Pradesh' } for decoding if needed
    # Or keep as { 'Andhra Pradesh': 0 } for encoding user input
    lookup_encoders[col] = {v: k for k, v in encoders[col].items()}

joblib.dump(lookup_encoders, 'production_encoders.pkl')
print("Success! 'production_model.pkl' and 'production_encoders.pkl' saved.")