FROM python:3.12-slim
WORKDIR /app
# Tesseract (OCR des photos de comptes rendus), avec le français
# (nouvelles tentatives : les miroirs Debian sont parfois lents depuis Docker Desktop)
RUN echo 'Acquire::Retries "10"; Acquire::http::Timeout "60";' > /etc/apt/apt.conf.d/80-reessais \
    && apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-fra \
    && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir --retries 10 --timeout 60 -r requirements.txt
COPY . .
# Les modèles arrivent par le volume ./api/modeles (lecture seule)
RUN mkdir -p /app/modeles && useradd --create-home --uid 10001 amal && chown -R amal /app
USER amal
EXPOSE 8000
# Un seul processus, plusieurs fils : le modèle, l'explicateur SHAP et la limite de tentatives
# de connexion sont partagés. Délai long : l'OCR d'une photo peut prendre quelques secondes.
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "--workers", "1", "--threads", "4", "--timeout", "120", "--access-logfile", "-", "app:app"]
