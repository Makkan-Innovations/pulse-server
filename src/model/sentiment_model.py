#Importing pipeline from the library transformers to load the chosen model
from transformers import pipeline

#Choosen model from the cardiffnlp repository on huggingface
MODEL_NAME = "cardiffnlp/twitter-roberta-base-sentiment-latest"

#Standardizing raw model into clean lowercase sentiment labels

label_map = {
    "negative": "negative",
    "neutral": "neutral",
    "positive": "positive",
    "LABEL_0": "negative",
    "LABEL_1": "neutral",
    "LABEL_2": "positive"
}

class SentimentAnalyzer:
    def __init__(self, model_name: str = MODEL_NAME):
        #Loading the model once when initialized so repeated calls are fast
        self.pipe = pipeline(
            "sentiment-analysis",
              model=model_name,
              truncation=True,
              max_length=512,
        )

    def _clean_label(self, raw_label: str) -> str:
        cleaned = raw_label.strip().lower()
        #To convert different model output labels to a common format of "negative", "neutral", or "positive"
        return label_map.get(cleaned, label_map.get(raw_label.strip(), "neutral"))

    #For a single text (/predict endpoint)
    def predict(self, text: str) -> dict:
        if not isinstance(text, str):
            return {"sentiment": "neutral", "score": 0.0}
        text = text.strip()
        if not text:
            return {"sentiment": "neutral", "score": 0.0}

        #Getting the prediction from the model
        pred = self.pipe(text)[0]
        return {
            "sentiment": self._clean_label(pred["label"]),
            "score": round(float(pred["score"]), 4)
        }

    def predict_list(self, texts: list[str], batch_size: int = 16) -> list[dict]:
        if not texts:
            return []

        #To clean whitespace and keep track of which item are non-empty
        cleaned = [t.strip() if isinstance(t, str) else "" for t in texts]
        valid_indices = [i for i, text in enumerate(cleaned) if text]

        #Pre-filling default output so length and order of the output matches the input
        results = [{"sentiment": "neutral", "score": 0.0} for _ in cleaned]

        #To only send non-empty text to the model
        if valid_indices:
           valid_texts = [cleaned[i] for i in valid_indices]

        #Getting predictions for valid texts of batch size=16 (great for both 10 and 200 text)
           preds = self.pipe(valid_texts, batch_size=batch_size)

        #Updating results with actual predictions
           for idx, pred in zip(valid_indices, preds):
              results[idx] = {
                   "sentiment": self._clean_label(pred["label"]),
                   "score": round(float(pred["score"]), 4),
              }

        return results
