FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core && rm -rf /var/lib/apt/lists/* \
    && groupadd --system app && useradd --system --gid app --create-home app
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=app:app app.py moments.py captions.py ./
RUN python -m py_compile app.py moments.py captions.py \
    && python -c "import app, moments, captions; assert app.Settings(clipCount=8, focalX=25, focalY=75).clipCount == 8" \
    && ffmpeg -hide_banner -filters 2>&1 | grep -q subtitles
RUN mkdir -p /home/app/.cache && chown -R app:app /home/app
USER app
ENV HOME=/home/app HF_HOME=/home/app/.cache/huggingface
EXPOSE 8080
CMD ["uvicorn","app:app","--host","0.0.0.0","--port","8080"]
