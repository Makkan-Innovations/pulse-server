import os
import torch
from transformers import pipeline


# Chosen model from the CardiffNLP repository on Hugging Face.
MODEL_NAME = "cardiffnlp/twitter-roberta-base-sentiment-latest"

# Standardize raw model labels into clean sentiment names.
label_map = {
    "negative": "negative",
    "neutral": "neutral",
    "positive": "positive",
    "LABEL_0": "negative",
    "LABEL_1": "neutral",
    "LABEL_2": "positive",
}


class SentimentAnalyzer:
    def __init__(self, model_name: str = MODEL_NAME):
        # Toggle mock mode via an environment variable.
        self.mock_mode = os.getenv("MOCK_SENTIMENT", "false").strip().lower() == "true"

        # Only load the Hugging Face pipeline outside mock mode.
        if not self.mock_mode:
            device = 0 if torch.cuda.is_available() else -1
            self.pipe = pipeline(
                "sentiment-analysis",
                model=model_name,
                truncation=True,
                max_length=512,
                device=device,
            )
        else:
            self.pipe = None

    def _clean_label(self, raw_label: str) -> str:
        cleaned = raw_label.strip().lower()
        return label_map.get(cleaned, label_map.get(raw_label.strip(), "neutral"))

    def predict_mock(self, text: str) -> dict:
        """Simple fallback for fast tests wen MOCK_SENTIMENT=True"""
        lowered = text.lower()
        if any(word in lowered for word in ["bad" , "terrible" , "awful" , "hate" , "slow" , "broken"]):
           return {"sentiment": "negative", "score" : 0.9}
        if any(word in lowered for word in ["good", "great", "awesome", "love","fast","helpful"]):
           return {"sentiment": "positive", "score": 0.9}
        return {"sentiment": "neutral", "score":0.75}

        #For a single text (/predict endpoint)
    def predict(self, text: str) -> dict:
        if not isinstance(text, str):
           return {"sentiment": "neutral", "score" : 0.0}

        cleaned_text = text.strip()
        if not cleaned_text:
           return {"sentiment": "neutral", "score" : 0.0}

        if self.mock_mode:
           return {"sentiment": "neutral", "score": 0.0}

        with torch.inference_mode():
            pred = self.pipe(cleaned_text)[0]

        return {
            "sentiment": self._clean_label(pred["label"]),
            "score": round(float(pred["score"]), 4),
        }
    #Updating for ML-14 to score multiple texts in batches of 16
    def predict_list(self, texts: list[str], batch_size: int = 16) -> list[dict]:
        """Score multiple texts while preserving input length and order."""
        if not texts:
           return []
       # To clean whitespace and track non-empty entries 
        cleaned = [t.strip() if isinstance(t, str) else "" for t in texts]
        valid_indices = [index for index, text in enumerate(cleaned) if text]

        #To pre-fill default outputs so length and ordering always match "text"
        results = [{"sentiment": "neutral", "score": 0.0} for _ in cleaned]

        if not valid_indices:
           return results

        valid_texts = [cleaned[index] for index in valid_indices]

        if self.mock_mode:
           mock_preds = [self._predict_mock(t) for t in valid_texts]
           for index, pred in zip(valid_indices, mock_preds):
               results[index] = pred
               return results

        #Running batch inference for faser execution
        with torch.inference_mode():
            preds = self.pipe(valid_texts, batch_size=batch_size)

        for index, pred in zip(valid_indices, preds):
            results[index] = {
                "sentiment": self._clean_label(pred["label"]),
                "score": round(float(pred["score"]), 4),
            }

        return results
