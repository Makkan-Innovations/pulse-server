# Importing the dependency called "FastAPI" from the library "fastapi"
from fastapi import FastAPI

#Importing BaseModel TO validate incoming Json from clients/BE
from pydantic import BaseModel

# Importing the SentimentAnalyzer class from the sentiment_model module in the model package
from sentiment_model import SentimentAnalyzer


# Creating an app called FastAPI and some description 
app=FastAPI(
    title="Pulse Server",
    description= "API for Pulse machine server",
    version="0.1.0",
)
#To load the snetiment model once when the server starts up
analyzer = SentimentAnalyzer()
#defining json body for single text
class PredictRequest(BaseModel):
    text: str

#defining expected json body for list of texts
class BatchPredictRequest(BaseModel):
    texts: list[str]


#get (retrieving the root called health and defining it to return a status)
@app.get("/health")
def health_check():
    return{"status":"Okay"}

#single text sentiment endpoint 
@app.post("/predict")
def predict_sentiment(payload: PredictRequest):
    #calling predict() from sentiment_model.py and returning sentiment and score
    return analyzer.predict(payload.text)

#Batch review endpoint to accept a list of texts and return their sentiment predictions
@app.post("/predict/batch")
def batch_predict_sentiment(payload: BatchPredictRequest):
    results = analyzer.predict_list(payload.texts)
    return {"results": results, "count": len(results)}