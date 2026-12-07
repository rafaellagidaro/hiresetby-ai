import shap
import joblib
import pandas as pd
import matplotlib.pyplot as plt
from src.config import MODEL_PATH

model = joblib.load(MODEL_PATH)
explainer = shap.TreeExplainer(model)


def explain_prediction(data: dict):
    df = pd.DataFrame([data])
    shap_values = explainer.shap_values(df)
    return shap_values.tolist()


def summary_plot(X: pd.DataFrame, path: str = "shap_summary.png"):
    shap_values = explainer.shap_values(X)
    shap.summary_plot(shap_values, X, show=False)
    plt.tight_layout()
    plt.savefig(path, dpi=150, bbox_inches="tight")
    plt.close()
    return path


def force_plot(data: dict, path: str = "shap_force.html"):
    df = pd.DataFrame([data])
    shap_values = explainer.shap_values(df)
    base_value = explainer.expected_value
    plot = shap.force_plot(base_value, shap_values[0], df.iloc[0], matplotlib=False)
    shap.save_html(path, plot)
    return path
