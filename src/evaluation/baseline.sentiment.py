import pandas as pd
from sklearn.metrics import accuracy_score, classification_report
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

#Loading the shared 100 samples dataset from the CSV file created in the previous step.
from pathlib import Path

DATA_PATH = Path(__file__).resolve().parent / "eval_100_samples.csv"
df = pd.read_csv(DATA_PATH)

#2. cleaning the text data by removing any leading or trailing whitespace and converting the text to lowercase for consistency.
y_true = df["true_label"].astype(str).str.strip().str.lower().tolist()

#2. Intializing simple VADER lexicon analyzer

analyzer = SentimentIntensityAnalyzer()

def analyze_sentiment(text:str) -> str:
    """
    Analyzes the sentiment of the given text using VADER sentiment analysis.

    Args:
        text (str): The input text to analyze.

    Returns:
        str: The predicted sentiment label ("Negative", "Neutral", or "Positive").
    """
    # Getting the sentiment scores for the input text
    scores = analyzer.polarity_scores(str(text))['compound']
    if scores >= 0.05:
        return "positive"
    elif scores <= -0.05:
        return "negative"
    else:
        return "neutral"
    
#Run the baseline prediction on evey text in the data sample

y_pred = [analyze_sentiment(text) for text in df["text"]]

#Calculating the overall baselne accuracy 
accuracy = accuracy_score(y_true, y_pred)
print(f"Baseline Accuracy: {accuracy:.2%}\n")

#printing the precision, recall, F1-score, and count of each sentiment class

print(
    classification_report(
        y_true,
        y_pred,
        labels=["negative", "neutral", "positive"],
        digits=4,
        zero_division=0
        )
)






