FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 TIKA_VERSION=3.2.3.0
RUN apt-get update && apt-get install -y --no-install-recommends openjdk-21-jre-headless tesseract-ocr tesseract-ocr-eng curl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/document-worker
RUN curl -fsSL "https://repo1.maven.org/maven2/org/apache/tika/tika-server-standard/${TIKA_VERSION}/tika-server-standard-${TIKA_VERSION}.jar" -o /opt/tika-server.jar
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py entrypoint.sh ./
RUN chmod +x /opt/document-worker/entrypoint.sh
ENV PORT=8080 TIKA_SERVER_URL=http://127.0.0.1:9998
EXPOSE 8080
CMD ["/opt/document-worker/entrypoint.sh"]
