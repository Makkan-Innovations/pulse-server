import os
# Importing the dependency called "FastAPI" from the library "fastapi"
from fastapi import FastAPI

#Updated ml-25 library
from summarizer import GroundedSummarizer

#Importing BaseModel TO validate incoming Json from clients/BE
from pydantic import BaseModel, Field

# Importing the SentimentAnalyzer class from the sentiment_model module in the model package
from sentiment_model import SentimentAnalyzer

# [POSITION 1 - TOP IMPORTS] Import ThemeGrouper for open-text theme grouping (ML-21)
try:
    # Works when running uvicorn from inside src/model
    from theme_grouper import ThemeGrouper
except ImportError:
    # Fallback when running from the project root folder
    from src.model.theme_grouper import ThemeGrouper

# ml-22 : Import NegativeFlagger whether running from src/model or repo root (ML-22)
try:
    from negative_flagger import NegativeFlagger  # Works when cwd/app-dir is src/model
except ImportError:
    from src.model.negative_flagger import NegativeFlagger  # Fallback from repo root

# Creating an app called FastAPI and some description 
app=FastAPI(
    title="Pulse Server",
    description= "API for Pulse machine server",
    version="0.1.0",
)

#Updated:cHECKING IF MOCK MODE IS ENABLED BY READING THE ENVIRONMENT VARIABLE "MOCK_MODE"
use_mock =(
    os.getenv("MOCK_MODE", "").strip().lower() in {"1", "yes", "true"}
    or os.getenv("MOCK_SENTIMENT", "").strip().lower() in {"1", "yes", "true"}
)

#To load the sentiment model once when the server starts up
#Updated: Loading the real ROBERTa model if MOCK_MODE is not enabled, otherwise using a mock model for testing

analyzer = None if use_mock else SentimentAnalyzer()
summarizer = GroundedSummarizer()

# [POSITION 2 - STARTUP INSTANCES] Creating ThemeGrouper once at startup right under summarizer
theme_grouper = ThemeGrouper()

# ml 22 -Creaeting NegativeFlagger once at startup with default threshold 0.85
negative_flagger = NegativeFlagger(threshold=0.85)

#defining json body for single text
class PredictRequest(BaseModel):
    text: str

#ML-14 Updated; defining expected json body for list of texts
class BatchPredictRequest(BaseModel):
    #Raising from 100 to 250 so 200 answer batch (ml-14) is accepted
    texts: list[str] = Field(
        ...,
        min_length=1,
        max_length=250,
        description="List of texts to analyze ( up tp 250)",
    )

#Updated for ml-15: SummarizeRequest to request schema for grounded summarization (/summarize)
class SummarizeRequest(BaseModel):
    texts: list[str] = Field(..., min_length= 1, max_length=250)
    max_sentences: int = Field(
        default=3,
        ge=1,
        le = 10,
        description= " maximun no of grounded sentences to return",
    )


# [POSITION 3 - REQUEST SCHEMAS] Add ThemeGroupRequest right below SummarizeRequest (ML-21)
class ThemeGroupRequest(BaseModel):
    texts: list[str] = Field(
        ...,  # Required list of open-text answers
        min_length=1,  # Reject empty lists with 422
        max_length=250,  # Cap batch size at 250 items
        description="List of open-text answers to group into themes (up to 250)",
    )
    max_themes: int = Field(
        default=5,  # Default maximum number of theme groups
        ge=1,  # At least 1 theme group
        le=15,  # At most 15 theme groups
        description="maximum number of theme groups to return",
    )

# ml 22- Request schema for flagging strongly negative feedback (ML-22)
class FlagNegativeRequest(BaseModel):
    texts: list[str] = Field(
        ...,  # Required list of open-text answers
        min_length=1,  # Reject empty lists with HTTP 422
        max_length=250,  # Match batch size cap across endpoints
        description="List of feedback texts to check for strong negative sentiment",
    )
    threshold: float = Field(
        default=0.85,  # Default score cutoff for strong negative feedback
        ge=0.0,  # Minimum allowed confidence score
        le=1.0,  # Maximum allowed confidence score
        description="Minimum negative confidence score (0.0 to 1.0) required to flag",
    )


#Updated:To return a fixed, predictable response for testing purposes when MOCK_MODE is enabled
def mock_predict(text: str) -> dict:
    #Normalizing the text to lowercase and stripping whitespace for consistent matching
    cleaned = text.strip().lower() if isinstance(text, str) else ""

    #Returning a fixed sentiment and score based on the content of the text
    if not cleaned:
        return {"sentiment": "neutral", "score": 0.5}

    #Checking common negative word first to avoid false positives in positive sentiment
    if any(word in cleaned for word in ["bad", "terrible", "awful", "worst"]):
        return {"sentiment": "negative", "score": 0.91}

    #Checking common positive words to determine positive sentiment
    if any(word in cleaned for word in ["good", "great", "excellent", "best"]):
        return {"sentiment": "positive", "score": 0.95} 

    #Updated: Defaulting to neutral sentiment if no strong positive or negative words are found
    return {"sentiment": "neutral", "score": 0.72}


#get (retrieving the root called health and defining it to return a status)
@app.get("/health")
def health_check():
    return{"status":"Okay"}

#single text sentiment endpoint 
@app.post("/predict")
def predict_sentiment(payload: PredictRequest):
    #calling predict() from sentiment_model.py and returning sentiment and score
    if use_mock:
        return mock_predict(payload.text)
    #Otherwise, using the real SentimentAnalyzer to predict sentiment for the input text
    return analyzer.predict(payload.text)

#Batch review endpoint to accept a list of texts and return their sentiment predictions
@app.post("/predict/batch")
def batch_predict_sentiment(payload: BatchPredictRequest):
    if use_mock:
        results = [mock_predict(text) for text in payload.texts]
        return {"results": results, "count": len(results)}
    #Otherwise running the batch prediction using the real SentimentAnalyzer and returning the results along with the count of predictions

    results = analyzer.predict_list(payload.texts)
    return {"results": results, "count": len(results)}

#Grounded extractive summary endpoint (ml-15)

@app.post("/summarize")
def summarize_texts(payload: SummarizeRequest):
    result = summarizer.summarize(
        texts=payload.texts,
        max_sentences=payload.max_sentences,
    )

    return {
        "summary": result["summary"],
        "highlights": result["highlights"],
        "source_count": result["source_count"],
        "mode":"mock" if use_mock else "live",
    }

# [POSITION 4 - ENDPOINTS] Add POST /themes at the bottom right after POST /summarize (ML-21)
@app.post("/themes")
def group_themes(payload: ThemeGroupRequest):
    # Group open-text responses using ThemeGrouper
    result = theme_grouper.group(
        texts=payload.texts,
        max_themes=payload.max_themes,
    )
    # Return grouped themes, counts, and current mode
    return {
        "themes": result["themes"],  # List of theme dicts with label, count, and answers
        "total_answers": result["total_answers"],  # Total non-empty answers grouped
        "theme_count": result["theme_count"],  # Number of theme groups returned
        "mode": "mock" if use_mock else "live",  # Indicate mock or live runtime mode
    }

# Strongly negative feedback flagging endpoint (ML-22)
@app.post("/flag-negative")
def flag_negative_feedback(payload: FlagNegativeRequest):
    # Choose batch predictor based on active mock vs. live mode
    def _predict_batch(items: list[str]) -> list[dict]:
        if use_mock:  # Use fast deterministic mock_predict when mock mode is enabled
            return [mock_predict(item) for item in items]
        return analyzer.predict_list(items)  # Use real RoBERTa SentimentAnalyzer in live mode

    # Run NegativeFlagger over incoming texts using the selected batch predictor
    report = negative_flagger.flag_texts(
        texts=payload.texts,
        predict_batch_fn=_predict_batch,
        threshold=payload.threshold,
    )

    # Return full report plus active mode
    return {
        "results": report["results"],  # Every evaluated text with sentiment, score, and flagged bool
        "flagged_items": report["flagged_items"],  # Subset of strongly negative items
        "total_count": report["total_count"],  # Total items evaluated
        "flagged_count": report["flagged_count"],  # Number of strongly negative items
        "threshold": report["threshold"],  # Cutoff score used
        "mode": "mock" if use_mock else "live",  # Current runtime mode
    }