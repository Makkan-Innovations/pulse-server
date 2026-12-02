# To measures how fast each model runs
import time 
# To read the CSV file containing the 100 samples dataset
import pandas as pd
#To calculate accuracy and generate classification report
from sklearn.metrics import accuracy_score, classification_report
#To load the pretrained models
from transformers import pipeline

#Loading the shared 100 samples dataset from the CSV file created in the previous step.
from pathlib import Path

DATA_PATH = Path(__file__).resolve().parent / "eval_100_samples.csv"
df = pd.read_csv(DATA_PATH)

#Normalizing true labels to lowercase for consistency
y_true = df["true_label"].astype(str).str.strip().str.lower().tolist()
texts = df["text"].astype(str).tolist()

#2. picking two pretrained model to test on the exact same text

models ={
  "twitter_roberta": "cardiffnlp/twitter-roberta-base-sentiment-latest",
"distilbert_sst2": "distilbert-base-uncased-finetuned-sst-2-english",
}

def clean_label(raw_label: str) -> str:
    # To convert different model output labels to a common format of "negative", "neutral", or "positive"
    label = raw_label.strip().lower()
    if label.startswith("pos") or label in {"label_2", "2"}:
        return "positive"
    if label.startswith("neg") or label in {"label_0", "0"}:
        return "negative"
    return "neutral"

#To store the results of each model's performance
results = []

#To run each model on the same dataset and measure their performance
for model_name, model_path in models.items():
    #Loading the pretrained model using the pipeline function from transformers library
    sentiment_analyzer = pipeline("sentiment-analysis", model=model_path)
    
    #Measuring the time taken to run the model on all texts
    #To start the timer before predicting
    start_time = time.perf_counter()
    #Batching the speed up for local inference
    y_pred_raw = sentiment_analyzer(texts, batch_size=16)
    # Total seconds taken for all the 100 samples to be predicted by the model
    elapsed_time = time.perf_counter() - start_time

    
    #Cleaning the raw predictions to a common format
    y_pred = [clean_label(item["label"]) for item in y_pred_raw]
    
    #Calculating accuracy and generating classification report
    #To calculate the overall accucracy of 100 samples
    accuracy = accuracy_score(y_true, y_pred)
    #To calculate the average time taken per sample in milliseconds
    avg_ms = (elapsed_time / len(texts)) * 1000

    report = classification_report(
        y_true,
        y_pred,
        labels=["negative", "neutral", "positive"],
        digits=4,
        zero_division=0
    )
    
    #Storing the results for this model
    results.append({
        "model": model_name,
        "accuracy": round (accuracy * 100, 2),
        "total_time_sec": round(elapsed_time, 2),
        "classification_report": report,
        "avg_ms_per_sample": round(avg_ms, 1)
    })
    
#To print the results of each model's performance
for result in results:
    print("" + "=" * 50)
    print(f"Model: {result['model']}")
    print(f"Accuracy: {result['accuracy']}%")
    print(f"Total Time (sec): {result['total_time_sec']}")
    print(f"Average Time per Sample (ms): {result['avg_ms_per_sample']}")
    print("Classification Report:")
    print(result['classification_report'])
    print("-" * 50)