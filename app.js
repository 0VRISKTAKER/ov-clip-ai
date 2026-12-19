const $ = (id) => document.getElementById(id);

const videoInput = $("videoInput");
const uploadArea = $("uploadArea");
const linkArea = $("linkArea");
const uploadTab = $("uploadTab");
const linkTab = $("linkTab");
const fileName = $("fileName");
const createButton = $("createClips");
const progressArea = $("progressArea");
const progressBar = $("progressBar");
const progressText = $("progressText");
const progressPercent = $("progressPercent");
const progressDetail = $("progressDetail");
const emptyState = $("emptyState");
const clipResults = $("clipResults");
const clipCount = $("clipCount");

let videoFile = null;
let videoURL = null;
let video = null;
let clips = [];

function showTab(tab) {
  const upload = tab === "upload";

  uploadArea.classList.toggle("hidden", !upload);
  linkArea.classList.toggle("hidden", upload);

  uploadTab.classList.toggle("active", upload);
  linkTab.classList.toggle("active", !upload);
}

uploadTab.addEventListener("click", () => showTab("upload"));
linkTab.addEventListener("click", () => showTab("link"));

videoInput.addEventListener("change", () => {
  const file = videoInput.files[0];
  if (!file) return;

  if (!file.type.startsWith("video/")) {
    alert("Please select a video file.");
    return;
  }

  if (videoURL) URL.revokeObjectURL(videoURL);

  videoFile = file;
  videoURL = URL.createObjectURL(file);

  fileName.textContent =
    file.name + " · " + (file.size / 1024 / 1024).toFixed(1) + " MB";

  if (video) video.remove();

  video = document.createElement("video");
  video.src = videoURL;
  video.preload = "metadata";
  video.playsInline = true;
  video.muted = true;

  video.addEventListener("loadedmetadata", () => {
    fileName.textContent =
      file.name +
      " · " +
      formatTime(video.duration) +
      " · " +
      (file.size / 1024 / 1024).toFixed(1) +
      " MB";
  });

  video.addEventListener("error", () => {
    alert("Safari couldn't read this video format.");
  });

  uploadArea.style.borderColor = "#895cff";
});

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "Unknown duration";

  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);

  return mins + ":" + String(secs).padStart(2, "0");
}

function updateProgress(percent, title, detail) {
  progressArea.classList.remove("hidden");
  progressBar.style.width = percent + "%";
  progressPercent.textContent = percent + "%";
  progressText.textContent = title;
  progressDetail.textContent = detail;
}

function makeSegments(duration, maxLength) {
  const segments = [];
  const length = Math.min(maxLength, duration);

  if (duration <= length) {
    return [{ start: 0, end: duration }];
  }

  const count = Math.min(
    8,
    Math.max(2, Math.ceil(duration / (length * 2)))
  );

  for (let i = 0; i < count; i++) {
    const start = Math.round(
      (i * (duration - length)) / (count - 1)
    );

    segments.push({
      start,
      end: Math.min(duration, start + length)
    });
  }

  return segments;
}

createButton.addEventListener("click", async () => {
  if (!videoFile || !video) {
    alert("Choose a video from your iPhone first.");
    return;
  }

  if (!Number.isFinite(video.duration) || video.duration <= 0) {
    alert("Wait for your video to finish loading.");
    return;
  }

  createButton.disabled = true;
  createButton.textContent = "Preparing suggestions...";

  updateProgress(
    15,
    "Reading video...",
    "Checking video duration and clip settings."
  );

  await new Promise(resolve => setTimeout(resolve, 300));

  const maxLength = Number($("clipLength").value);
  const style = $("clipStyle").value;

  clips = makeSegments(video.duration, maxLength);

  updateProgress(
    65,
    "Creating clip suggestions...",
    "Preparing preview ranges from your video."
  );

  await new Promise(resolve => setTimeout(resolve, 400));

  renderClips();

  updateProgress(
    100,
    "Suggestions ready",
    "These are time-based suggestions, not AI-selected highlights yet."
  );

  createButton.disabled = false;
  createButton.innerHTML = "<span>✦</span> Find my best clips";

  progressArea.scrollIntoView({
    behavior: "smooth",
    block: "nearest"
  });
});

function renderClips() {
  clipResults.innerHTML = "";
  emptyState.classList.add("hidden");

  clipCount.textContent =
    clips.length + (clips.length === 1 ? " clip" : " clips");

  clips.forEach((clip, index) => {
    const card = document.createElement("article");
    card.className = "clip-card";

    const heading = document.createElement("h3");
    heading.textContent = "Clip " + (index + 1);

    const description = document.createElement("p");
    description.textContent =
      formatTime(clip.start) + " – " + formatTime(clip.end) +
      " · " + formatTime(clip.end - clip.start);

    const preview = document.createElement("button");
    preview.className = "primary-button";
    preview.textContent = "Preview this section";

    preview.addEventListener("click", () => {
      video.currentTime = clip.start;
      video.controls = true;
      video.muted = false;

      video.play().catch(() => {
        alert("Tap the video to start playback.");
      });

      video.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    });

    const exportButton = document.createElement("button");
    exportButton.className = "tab";
    exportButton.textContent = "Export options";

    exportButton.addEventListener("click", () => {
      alert(
        "Video export is not implemented in this version. " +
        "The clip range is " + formatTime(clip.start) +
        " to " + formatTime(clip.end) + "."
      );
    });

    card.append(heading, description, preview, exportButton);
    clipResults.appendChild(card);
  });
}

// Show the original video preview.
videoInput.addEventListener("change", () => {
  if (!videoURL) return;

  let existing = $("videoPreview");
  if (existing) existing.remove();

  const preview = document.createElement("video");
  preview.id = "videoPreview";
  preview.src = videoURL;
  preview.controls = true;
  preview.playsInline = true;
  preview.preload = "metadata";
  preview.style.width = "100%";
  preview.style.maxHeight = "420px";
  preview.style.marginTop = "16px";
  preview.style.borderRadius = "12px";
  preview.style.background = "#000";

  uploadArea.appendChild(preview);
  video = preview;
});

// Prevent accidental loss of the current project.
window.addEventListener("beforeunload", () => {
  if (videoURL) URL.revokeObjectURL(videoURL);
});

console.log("OV CLIP AI studio initialized.");
