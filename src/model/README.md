# Pulse Health FastAPI Service Skeleton

## Description
This directory contain the intial FastAPI service skeleton for the pulse ml service. To provide the health-check endpoint, python dependency and docker management or container.

## Project structure
### src/model
- pulse.py : It define the FastAPI app and /health endpoint
- requirements.txt: dependency
- README.md : Overview of the project
- Dockerfile : It define how to build the image and run the service in the container.
- .dockerignore : It exclude unnecessary files
- .gitignore: It exclude specfic files from git tracking

## Requirement

- Docker Desktop with its container engine running.

- Alternatively, Python 3.12 or a compatible Python version for local development.

## Build the Docker Image
Run the following command from the repository root:
```bash
docker build -f src/model/Dockerfile -t pulse-model:dev src/model
```
This builds the image using src/model/ as the Docker build context.

## Run the Service
```bash
docker run --rm -p 8001:8000 pulse-model:dev
```

The service will listen on port 8000 inside the container and be accessible on port 8001 on the host machine.

## Test the Health Endpoint

Open the following URL in your browser:

http://127.0.0.1:8001/health

A successful response should return HTTP 200 and the JSON status defined in pulse.py.

## View the API Documentation

http://127.0.0.1:8001/docs

## Container Health Monitoring

The Dockerfile defines a health check that requests /health every 30 seconds. Docker uses the response to report whether the container is healthy.



