# UseItUp API (FastAPI) container for Google Cloud Run.
#
# Only requirements.txt and the app/ package are copied into the image: no
# .env file, no service-account key, no tests or scripts. On Cloud Run the app
# authenticates to Firebase with the service's own identity (Application
# Default Credentials), so no key file is needed. See app/firebase.py.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PORT=8080

WORKDIR /srv

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY app ./app

# Run as an unprivileged user.
RUN useradd --create-home --uid 10001 appuser
USER appuser

EXPOSE 8080

# Cloud Run provides $PORT. --proxy-headers: requests arrive through Google's front end.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
