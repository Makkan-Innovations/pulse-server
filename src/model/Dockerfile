# A lightweight python image base for the container

FROM python:3.12-slim

#Creating a work directory named app
WORKDIR /app

# Copying the dependencies called requirements.txt into the container
COPY requirements.txt .
#Installing the package needed for the python
RUN pip install --no-cache-dir --timeout=300 --retries=10 torch --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir --timeout=300 --retries=10 -r requirements.txt

#Pre-downloading the sentiment model weights to avoid downloading them at runtime
RUN python -c "from transformers import pipeline; pipeline('sentiment-analysis', model='cardiffnlp/twitter-roberta-base-sentiment')"


#Copying the sentiment_model.py file into the container
COPY src/ ./src/ 
COPY sentiment_model.py .
#Exposing port 8000 for the FastAPI application
EXPOSE 8000


#Making sure the health endpoint result runs well and giving it a timeout
HEALTHCHECK --interval=30s --timeout=5s --start-period=8s --retries=3\
 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)" || exit 1

 #To make this accesible and start uvicorn outside the container
CMD ["uvicorn", "pulse:app", "--app-dir","src/model", "--host", "0.0.0.0", "--port", "8000"]
