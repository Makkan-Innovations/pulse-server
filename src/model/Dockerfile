FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

RUN useradd --create-home pulseuser

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY pulse.py .

USER pulseuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=8s --retries=3\
 CMD python -c "import urllb.request; urllib.request.urlopen('http://127.0.0.1:8001/health', timeout=3)" || exit 1

CMD ["uvicorn", "pulse:app", "--host", "0.0.0.0", "--port", "8000"]
