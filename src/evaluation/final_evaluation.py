import sys
import time
from pathlib import Path
import pandas as pd
from sklearn.metrics import accuracy_score, classification_report

# Locating the src/evaluation folder and loading the sentiment model explicitly.
EVAL_DIR = Path(__file__).resolve().parent
MODEL_DIR = EVAL_DIR.parent / "model"

import importlib.util

MODEL_PATH = MODEL_DIR / "sentiment_model.py"
if not MODEL_PATH.is_file():
    raise FileNotFoundError(f"Sentiment model not found at: {MODEL_PATH}")

spec = importlib.util.spec_from_file_location("sentiment_model", MODEL_PATH)
if spec is None or spec.loader is None:
    raise ImportError(f"Could not load sentiment model from: {MODEL_PATH}")

sentiment_model = importlib.util.module_from_spec(spec)
sys.modules["sentiment_model"] = sentiment_model
spec.loader.exec_module(sentiment_model)
SentimentAnalyzer = sentiment_model.SentimentAnalyzer

#Loading the shared 100 samples dataset from the CSV file created in the previous step.
DATA_PATH = EVAL_DIR / "eval_100_samples.csv"
df=pd.read_csv(DATA_PATH)

#Extracting te review texts and their true labels from the DataFrame
texts = df["text"].astype(str).tolist()
y_true = df["true_label"].astype(str).str.strip().str.lower().tolist()

#Intializing the SentimentAnalyzer class to use the same model as the server
analyzer = SentimentAnalyzer()

#Running the batch prediction on the 100 samples using the same model as the server
start_time = time.perf_counter()
predictions = analyzer.predict_list(texts, batch_size=16)
elapsed_time = time.perf_counter() - start_time

#Pulling just the predicted sentiment labels from the predictions
y_pred = [item["sentiment"] for item in predictions]

#Computing final accuracy and averge miliseconds per sample
accuracy = accuracy_score(y_true, y_pred) * 100
avg_ms = (elapsed_time / len(texts)) * 1000

#Printing the final verification report for PR description

print("FINAL EVALUATION REPORT")
print("------------------------")
print(f"Total Samples Evaluated: {len(texts)}")
print(f"Final Accuracy: {accuracy:.2f}% (Baseline VADER: 50.00%)")
print(f"Total Time Taken: {elapsed_time:.4f} seconds")
print(f"Avg Latency : {avg_ms:.2f} ms/sample")
print("\nClassification Report:")
print(classification_report(y_true, y_pred, labels=["negative", "neutral", "positive"], target_names=["Negative", "Neutral", "Positive"], digits=4, zero_division=0))
print("------------------------")


