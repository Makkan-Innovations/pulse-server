import os
# Importing the dependency called "FastAPI" from the library "fastapi"
from fastapi import FastAPI

#Updated ml-25 library
from summarizer import GroundedSummarizer

#Importing BaseModel TO validate incoming Json from clients/BE
from pydantic import BaseModel, Field

# Importing the SentimentAnalyzer class from the sentiment_model module in the model package
from sentiment_model import SentimentAnalyzer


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