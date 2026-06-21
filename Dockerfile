# Multi-Agent Website Builder - container image
# Pinned to Python 3.12 because CrewAI/Streamlit do not yet support 3.14.

FROM python:3.12-slim

# git is required by GitPython for the Git Master agent's tools.
RUN apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*

# Sensible Python defaults inside the container.
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Install dependencies first so this layer is cached across code changes.
COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

# Copy the application code (shared engine + Streamlit UI).
COPY core.py app.py ./

# Streamlit's default port.
EXPOSE 8501

# Bind to 0.0.0.0 so the UI is reachable from the host.
CMD ["streamlit", "run", "app.py", \
     "--server.address=0.0.0.0", \
     "--server.port=8501", \
     "--server.headless=true"]
