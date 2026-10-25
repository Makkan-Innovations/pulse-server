# A lightweight python image base for the container

FROM python:3.12-slim

#Telling python not to create pyc file in the container
ENV PYTHONDONTWRITEBYTECODE=1
#To send python log directly to the container output
ENV PYTHONUNBUFFERED=1

#Creating a workind directory named app
WORKDIR /app

#Creating a non-root user for smooth app running
RUN useradd --create-home pulseuser

# Copying the dependencies called requirements.txt into the container
COPY requirements.txt .
#Installing the package needed for the python
RUN pip install --no-cache-dir -r requirements.txt

#Copying the FastAPI application into the container
COPY pulse.py .

#Running the application as the non-root user
USER pulseuser

#Documenting the FastAPI inside the container 
EXPOSE 8000

#Making sure the health endpoint result runs well and giving it a timeout
HEALTHCHECK --interval=30s --timeout=5s --start-period=8s --retries=3\
 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8001/health', timeout=3)" || exit 1

 #To make the appaccesible and start uvicorn outside the container
CMD ["uvicorn", "pulse:app", "--host", "0.0.0.0", "--port", "8000"]
