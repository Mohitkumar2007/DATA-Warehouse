FROM maven:3.9.11-eclipse-temurin-21 AS weka
WORKDIR /build
COPY weka-engine/ ./
RUN mvn -B -q package

FROM python:3.13.5-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends openjdk-17-jre-headless && rm -rf /var/lib/apt/lists/* \
    && groupadd -g 10001 basketiq && useradd -u 10001 -g basketiq -m basketiq \
    && mkdir -p /app /data/raw /data/processed /data/synthetic /data/arff /opt/weka \
    && chown -R basketiq:basketiq /app /data
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY scripts/fetch_samples.py /app/scripts/fetch_samples.py
RUN python /app/scripts/fetch_samples.py --data-dir /data && chown -R basketiq:basketiq /data
COPY --from=weka /build/target/basketiq-weka.jar /opt/weka/basketiq-weka.jar
COPY --chown=basketiq:basketiq backend/ ./
USER 10001:10001
EXPOSE 8000
CMD ["uvicorn","app.main:app","--host","0.0.0.0","--port","8000"]
