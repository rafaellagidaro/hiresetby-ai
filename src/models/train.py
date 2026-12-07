from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, roc_auc_score
from xgboost import XGBClassifier
import joblib
import numpy as np
from src.config import MODEL_PATH


def train_model(df):
    X = df[['tempo_resposta', 'feedback_bin', 'score_curriculo']]
    y = df['status_bin']

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    # Peso da classe minoritaria, para lidar com o desbalanceamento
    # sem criar dados sinteticos.
    n_neg = (y_train == 0).sum()
    n_pos = (y_train == 1).sum()
    scale_pos_weight = n_neg / n_pos if n_pos else 1.0

    model = XGBClassifier(
        n_estimators=200,
        max_depth=4,
        learning_rate=0.1,
        subsample=0.9,
        colsample_bytree=0.9,
        scale_pos_weight=scale_pos_weight,
        eval_metric='logloss',
        random_state=42,
    )

    model.fit(X_train, y_train)
    joblib.dump(model, MODEL_PATH)

    y_pred = model.predict(X_test)
    y_proba = model.predict_proba(X_test)[:, 1]

    print(f"Acuracia: {accuracy_score(y_test, y_pred):.4f}")
    print(f"Precisao: {precision_score(y_test, y_pred, zero_division=0):.4f}")
    print(f"Recall: {recall_score(y_test, y_pred, zero_division=0):.4f}")
    print(f"F1: {f1_score(y_test, y_pred, zero_division=0):.4f}")
    print(f"ROC AUC: {roc_auc_score(y_test, y_proba):.4f}")
    print(f"scale_pos_weight: {scale_pos_weight:.2f}")

    return accuracy_score(y_test, y_pred)
