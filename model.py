import json
import os
import random
from google import genai
from google.genai import types
from dotenv import load_dotenv
import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional
import firebase_admin
from firebase_admin import credentials, firestore
from sklearn.cluster import KMeans
from sklearn.tree import DecisionTreeClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import classification_report, confusion_matrix, accuracy_score
from sklearn.model_selection import train_test_split
from scipy.stats import chi2_contingency
import uvicorn

router = APIRouter()

# --- Firebase Setup ---
# Check for FIREBASE_SERVICE_ACCOUNT env var (JSON string) or serviceAccountKey.json on disk
SERVICE_ACCOUNT_KEY = os.path.join(os.getcwd(), "serviceAccountKey.json")
SERVICE_ACCOUNT_JSON = os.environ.get("FIREBASE_SERVICE_ACCOUNT", "").strip()
db = None

try:
    if SERVICE_ACCOUNT_JSON:
        cred = credentials.Certificate(json.loads(SERVICE_ACCOUNT_JSON))
        firebase_admin.initialize_app(cred)
        db = firestore.client()
        print("Connected to Firebase using FIREBASE_SERVICE_ACCOUNT env var")
    elif os.path.exists(SERVICE_ACCOUNT_KEY):
        cred = credentials.Certificate(SERVICE_ACCOUNT_KEY)
        firebase_admin.initialize_app(cred)
        db = firestore.client()
        print(f"Connected to Firebase using {SERVICE_ACCOUNT_KEY}")
    else:
        print("Warning: No Firebase service account configured. Using SYNTHETIC DATA mode.")
except Exception as e:
    print(f"Error initializing Firebase: {e}. Using SYNTHETIC DATA mode.")

# --- Data Models ---
class StudentMetrics(BaseModel):
    id: str
    name: str
    totalAccuracy: float
    streak: int
    xp: int
    elo: int
    retention_rate: float
    category: str
    is_at_risk: bool

class AnalyticsResponse(BaseModel):
    students: List[StudentMetrics]
    status: str # 'success' or 'insufficient_data'
    source: str = 'firebase'

# --- Logic ---

def generate_synthetic_data(n=500, seed: Optional[int] = None):
    """Generates correlated synthetic student cohorts for testing and analytics demos."""
    rng = np.random.default_rng(seed) if seed is not None else np.random

    # Latent engagement/mastery factor ties accuracy, streak consistency, and XP together
    z = rng.normal(0, 1, n)
    accuracies = np.clip(np.round(79 + (11 * z) + rng.normal(0, 7.5, n), 1), 30, 100)

    # Higher engagement lowers geometric stop probability p, producing longer realistic streaks
    p_stop = np.clip(0.095 * np.exp(-0.65 * np.clip(z, -2.5, 2.5)), 0.025, 0.45)
    streaks = np.clip(rng.geometric(p_stop), 1, 45).astype(int)

    # XP scales with both consistency (streak) and performance (accuracy), clamped cleanly >= 50
    xps = np.clip(
        np.round(150 + (streaks * 45) + ((accuracies - 30) * 10) + rng.normal(0, 420, n)),
        50,
        None,
    ).astype(int)

    return pd.DataFrame({
        "id": [f"student_{i+1}" for i in range(n)],
        "name": [f"Student {i+1}" for i in range(n)],
        "total_accuracy": accuracies,
        "streak": streaks,
        "xp": xps,
    })

def calculate_metrics(df):
    """
    Calculates Retention Rate and Elo based on user requirements.
    Retention Rate = (Accuracy * 0.7) + (Normalized Streak * 0.3)
    Elo = 800 + (Accuracy - 50) * 10 + (XP / 100)
    """
    # Retention
    # Normalize streak approx to 0-1 (assuming 30 is a high streak)
    streak_norm = np.clip(df['streak'] / 30, 0, 1) * 100
    df['retention_rate'] = (df['total_accuracy'] * 0.7) + (streak_norm * 0.3)
    
    # Elo
    df['elo'] = 800 + (df['total_accuracy'] - 50) * 10 + (df['xp'] / 100)
    df['elo'] = df['elo'].astype(int)
    
    return df

def classify_students(df):
    """
    K-Means clustering: Top Performer, Consistent Learner, Needs Support
    Random Forest: Predict At Risk (Retention < 60%)
    """
    if len(df) < 5:
        return df, "insufficient_data"

    # --- Clustering ---
    features = ['total_accuracy', 'retention_rate', 'elo']
    X = df[features]
    
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)
    
    kmeans = KMeans(n_clusters=3, random_state=42, n_init=10)
    df['cluster'] = kmeans.fit_predict(X_scaled)
    
    # Map clusters safely (handles degenerate cases with fewer than 3 populated clusters)
    cluster_summary = df.groupby('cluster')['elo'].mean()
    sorted_clusters = cluster_summary.sort_values(ascending=False).index.tolist()
    tier_names = ['Top Performer', 'Consistent Learner', 'Needs Support']
    label_map = {
        cluster_id: tier_names[min(idx, len(tier_names) - 1)]
        for idx, cluster_id in enumerate(sorted_clusters)
    }
    df['category'] = df['cluster'].map(label_map)
    
    # --- Risk Prediction (Random Forest) ---
    # Target: Retention < 60%
    df['target_risk'] = df['retention_rate'] < 60
    
    # Features for specific prediction (Accuracy, Streak, XP)
    X_ml = df[['total_accuracy', 'streak', 'xp']]
    y_ml = df['target_risk']
    
    # Stratify split when both classes have sufficient samples
    n_test = int(np.ceil(len(df) * 0.3))
    n_train = len(df) - n_test
    can_stratify = (
        y_ml.nunique() > 1
        and y_ml.value_counts().min() >= 2
        and n_test >= y_ml.nunique()
        and n_train >= y_ml.nunique()
    )
    X_train, X_test, y_train, y_test = train_test_split(
        X_ml,
        y_ml,
        test_size=0.3,
        random_state=42,
        stratify=y_ml if can_stratify else None,
    )
    
    # --- Random Forest ---
    rf = RandomForestClassifier(n_estimators=100, random_state=42)
    rf.fit(X_train, y_train)
    y_pred_rf = rf.predict(X_test)
    
    print("\n--- Random Forest Report ---")
    print(classification_report(y_test, y_pred_rf))
    print("Confusion Matrix:")
    print(confusion_matrix(y_test, y_pred_rf))
    
    # Feature Importance
    importances = pd.DataFrame({
        'feature': X_ml.columns,
        'importance': rf.feature_importances_
    }).sort_values('importance', ascending=False)
    
    print("\nFeature Importance (What drives Risk?):")
    print(importances)

    # --- Decision Tree ---
    dt = DecisionTreeClassifier(random_state=42)
    dt.fit(X_train, y_train)
    y_pred_dt = dt.predict(X_test)

    print("\n--- Decision Tree Report ---")
    print(classification_report(y_test, y_pred_dt))
    
    # --- Significance Testing (Random Forest vs Heuristic) ---
    print("\n--- Significance Testing (RF vs Rule-Based Heuristic) ---")
    
    # 1. Define Heuristic: If retention_rate < 60 (calculated from acc & streak), then At Risk.
    #    Strictly based, if we didn't have retention_rate computed, we'd approximate.
    #    Here we simulate a 'Simple Rule' based only on Total Accuracy < 60 for contrast.
    y_pred_heuristic = X_test['total_accuracy'] < 60
    
    acc_rf = accuracy_score(y_test, y_pred_rf)
    acc_heuristic = accuracy_score(y_test, y_pred_heuristic)
    
    print(f"Random Forest Accuracy: {acc_rf:.4f}")
    print(f"Heuristic Accuracy:     {acc_heuristic:.4f}")
    
    # 2. McNemar's Test Contingency Table
    # Table layout:
    #                 Heuristic Correct    Heuristic Wrong
    # RF Correct          a (Yes/Yes)         b (Yes/No)
    # RF Wrong            c (No/Yes)          d (No/No)
    
    rf_correct = (y_pred_rf == y_test)
    heuristic_correct = (y_pred_heuristic == y_test)
    
    a = np.sum(rf_correct & heuristic_correct)
    b = np.sum(rf_correct & ~heuristic_correct)
    c = np.sum(~rf_correct & heuristic_correct)
    d = np.sum(~rf_correct & ~heuristic_correct)
    
    contingency_table = np.array([[a, b], [c, d]])
    print("\nContingency Table (McNemar's):")
    print(contingency_table)
    
    # 3. Calculate McNemar's Statistic
    # We use chi2_contingency for independence, but for McNemar's specifically:
    # statistic = (b - c)^2 / (b + c)
    # We can use the mcnemar test from statsmodels if available, but manual calculation is robust here.
    
    if (b + c) > 0:
        mcnemar_stat = (abs(b - c) - 1)**2 / (b + c) # with continuity correction
        # P-value from chi-square distribution with 1 degree of freedom
        from scipy.stats import chi2
        p_value = 1 - chi2.cdf(mcnemar_stat, 1)
        
        print(f"McNemar's Statistic (chi-squared): {mcnemar_stat:.4f}")
        print(f"P-value: {p_value:.4f}")
        
        if p_value < 0.05:
            print(">> Result: Statistically Significant Difference (p < 0.05)")
        else:
            print(">> Result: No Statistically Significant Difference")
    else:
        print(">> Result: Identical predictions (b+c=0), cannot compute McNemar's.")

    
    # Prediction for the application (predict on full dataset) - Using Random Forest as primary
    df['is_at_risk'] = rf.predict(X_ml)
    
    return df, "success"

@router.get("/analytics", response_model=AnalyticsResponse)
async def get_analytics(synthetic: bool = False):
    df_students = pd.DataFrame()
    data_source = "synthetic" if synthetic else "firebase"
    
    # 1. Fetch Data (unless synthetic mode is explicitly requested)
    connection_failed = False
    if not synthetic:
        if db:
            try:
                users_ref = db.collection('users')
                query = users_ref.where('role', '==', 'student').stream()
                
                data_list = []
                for doc in query:
                    d = doc.to_dict()
                    data_list.append({
                        "id": doc.id,
                        "name": d.get('name', 'Unknown'),
                        "total_accuracy": d.get('totalAccuracy', 0) or 0,
                        "streak": d.get('streak', 0) or 0,
                        "xp": d.get('xp', 0) or 0
                    })
                
                if data_list:
                    df_students = pd.DataFrame(data_list)
            except Exception as e:
                print(f"Error fetching from Firebase: {e}")
                connection_failed = True
        else:
            connection_failed = True
    
    # 2. Logic Branching
    if synthetic or connection_failed:
        if connection_failed and not synthetic:
            print("Connection to Firebase failed or DB not initialized. Using SYNTHETIC DATA.")
        data_source = "synthetic"
        df_students = generate_synthetic_data()
    elif df_students.empty or len(df_students) < 5:
        return {"students": [], "status": "insufficient_data", "source": "firebase"}

    # 4. Process Logic
    df_students = calculate_metrics(df_students)
    df_students, status = classify_students(df_students)
    
    if status == "insufficient_data":
         return {"students": [], "status": "insufficient_data", "source": data_source}

    # 5. Format Response
    result = []
    for _, row in df_students.iterrows():
        result.append({
            "id": row['id'],
            "name": row['name'],
            "totalAccuracy": float(row['total_accuracy']),
            "streak": int(row['streak']),
            "xp": int(row['xp']),
            "elo": int(row['elo']),
            "retention_rate": float(row['retention_rate']),
            "category": row['category'],
            "is_at_risk": bool(row['is_at_risk'])
        })
        
    return {"students": result, "status": "success", "source": data_source}
