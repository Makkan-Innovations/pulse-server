# Importing the dependency called "FastAPI" from the library "fastapi"
from fastapi import FastAPI

# Creating an app called FastAPI and some description 
app=FastAPI(
    title="Pulse Server",
    description= "API for Pulse machine server",
    version="0.1.0",
)

#get (retrieving the root called health and defining it to return a status)
@app.get("/health")
def health_check():
    return{"status":"Okay"}