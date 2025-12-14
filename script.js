const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const pipStopBtn = document.getElementById('pipStopBtn');
const pauseBtn = document.getElementById('pauseBtn'); // New Main Pause
const pipPauseBtn = document.getElementById('pipPauseBtn'); // New PiP Pause
const previewVideo = document.getElementById('previewVideo');
const placeholderText = document.getElementById('placeholderText');
const statusBadge = document.getElementById('statusBadge');
const micToggle = document.getElementById('micToggle');
const cameraToggle = document.getElementById('cameraToggle');
const toggleCameraBtn = document.getElementById('toggleCameraBtn');
const cameraContainer = document.getElementById('cameraContainer');
const pipContent = document.getElementById('pipContent');
const cameraVideo = document.getElementById('cameraVideo');
const timerDisplay = document.getElementById('timerDisplay');
const pipBtn = document.getElementById('pipBtn');

let mediaRecorder;
let recordedChunks = [];
let screenStream;
let cameraStream;
let micStream;
let combinedStream;
let audioContext;
let audioDestination;
let pipWindow = null;
let timerInterval;
let startTime;
let elapsedTime = 0; // Track actual duration excluding pauses
let isPaused = false;
let pauseStartTime;


// Visibility Management
function updateOverlayVisibility() {
    const isRecording = mediaRecorder && mediaRecorder.state === 'recording';
    const isPaused = mediaRecorder && mediaRecorder.state === 'paused';
    const hasCamera = !!cameraStream;

    // Show container if Recording (for timer) OR Camera is On
    if (isRecording || isPaused || hasCamera) {
        cameraContainer.classList.remove('hidden');
    } else {
        cameraContainer.classList.add('hidden');
    }

    // Toggle Video Element specifically
    if (hasCamera) {
        cameraVideo.style.display = 'block';
    } else {
        cameraVideo.style.display = 'none';
    }
}

// Camera Toggle Logic
async function toggleCamera(show) {
    if (show) {
        try {
            if (!cameraStream) {
                cameraStream = await navigator.mediaDevices.getUserMedia({ video: true });
                cameraVideo.srcObject = cameraStream;
                // Sync to PiP if open
                if (pipWindow) {
                    const pipVid = pipWindow.document.getElementById('pipCameraVideo');
                    if (pipVid) pipVid.srcObject = cameraStream;
                }
            }
        } catch (err) {
            console.error("Error accessing camera:", err);
            alert("Could not access camera. Please ensure you have granted permissions.");
            if (cameraToggle) cameraToggle.checked = false;
        }
    } else {
        if (cameraStream) {
            cameraStream.getTracks().forEach(track => track.stop());
            cameraStream = null;
        }
        cameraVideo.srcObject = null;
        // Sync to PiP
        if (pipWindow) {
            const pipVid = pipWindow.document.getElementById('pipCameraVideo');
            if (pipVid) pipVid.srcObject = null;
        }
    }
    updateOverlayVisibility();
}

// Handler for both toggles
document.body.addEventListener('click', (e) => {
    if (e.target.closest('#toggleCameraBtn') || e.target === cameraToggle) {
        // Simple toggle state check
        const currentState = !!cameraStream;
        const newState = !currentState;

        if (e.target === cameraToggle) {
            toggleCamera(e.target.checked);
        } else if (e.target.closest('#toggleCameraBtn')) {
            toggleCamera(newState);
            if (cameraToggle) cameraToggle.checked = newState;
        }
    }
});
// Initial check
cameraToggle.addEventListener('change', (e) => toggleCamera(e.target.checked));


// Timer Logic
function startTimer() {
    startTime = Date.now() - elapsedTime; // Resume from correct accumulated time
    timerInterval = setInterval(updateTimerDisplay, 1000);
}

function stopTimer() {
    clearInterval(timerInterval);
    elapsedTime = 0;
    timerDisplay.textContent = "00:00:00";
}

function pauseTimer() {
    clearInterval(timerInterval);
    elapsedTime = Date.now() - startTime; // Save duration
}

function updateTimerDisplay() {
    const diff = Date.now() - startTime;
    const h = Math.floor(diff / 3600000).toString().padStart(2, '0');
    const m = Math.floor((diff % 3600000) / 60000).toString().padStart(2, '0');
    const s = Math.floor((diff % 60000) / 1000).toString().padStart(2, '0');
    const timeStr = `${h}:${m}:${s}`;
    timerDisplay.textContent = timeStr;

    // Sync to PiP if open
    if (pipWindow) {
        const pipTimer = pipWindow.document.getElementById('pipTimerDisplay');
        if (pipTimer) pipTimer.textContent = timeStr;
    }
}


// Document PiP Logic
pipBtn.addEventListener('click', async () => {
    if (pipWindow) {
        // If already open, close it (move back)
        pipWindow.close();
        return;
    }

    if (!('documentPictureInPicture' in window)) {
        alert("Document Picture-in-Picture API is not supported in this browser. Please use Chrome 111+ or Edge.");
        return;
    }

    try {
        pipWindow = await documentPictureInPicture.requestWindow({
            width: 300,
            height: 400
        });

        // Copy styles
        [...document.styleSheets].forEach((styleSheet) => {
            try {
                const cssRules = [...styleSheet.cssRules].map((rule) => rule.cssText).join('');
                const style = document.createElement('style');
                style.textContent = cssRules;
                pipWindow.document.head.appendChild(style);
            } catch (e) {
                const link = document.createElement('link');
                link.rel = 'stylesheet';
                link.type = styleSheet.type;
                link.media = styleSheet.media;
                link.href = styleSheet.href;
                pipWindow.document.head.appendChild(link);
            }
        });

        // Create Mirrored Structure in PiP
        const pipBody = pipWindow.document.body;
        pipBody.classList.add('pip-mode'); // Optional hook for styles

        // Recreate the content structure with Screen Preview Background
        pipBody.innerHTML = `
            <div class="pip-content-wrapper" style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; background: #000; position: relative;">
                
                <!-- Screen Preview Layer (Background) -->
                <video id="pipScreenVideo" autoplay muted playsinline style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: contain; z-index: 0;"></video>
                
                <div style="position: relative; z-index: 10; display: flex; flex-direction: column; align-items: center; gap: 10px; width: 100%; height: 100%; justify-content: flex-end; padding-bottom: 50px;">
                    <!-- Camera Layer (Overlay) -->
                    <video id="pipCameraVideo" autoplay muted playsinline style="width: 120px; height: 120px; border-radius: 50%; object-fit: cover; border: 3px solid var(--primary-color); transform: scaleX(-1); background: black;"></video>
                    
                     <div class="pip-controls-overlay" style="display: flex; flex-direction: column; align-items: center; gap: 10px;">
                        <div id="pipTimerDisplay" class="timer">00:00:00</div>
                        <div class="action-buttons">
                            <button id="pipWinPauseBtn" class="btn-icon-warning"><i class="fa-solid fa-pause"></i></button>
                            <button id="pipWinStopBtn" class="btn-icon-danger"><i class="fa-solid fa-stop"></i></button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Connect Screen Preview if available
        const pipScreenVideo = pipWindow.document.getElementById('pipScreenVideo');
        if (screenStream && pipScreenVideo) {
            pipScreenVideo.srcObject = screenStream;
        }

        // Connect Mirrored Camera
        const pipCameraVideo = pipWindow.document.getElementById('pipCameraVideo');
        if (cameraStream) {
            pipCameraVideo.srcObject = cameraStream;
        } else {
            // Hide if no camera
            pipCameraVideo.style.display = 'none';
        }

        // Attach Event Listeners to New PiP Buttons
        pipWindow.document.getElementById('pipWinPauseBtn').addEventListener('click', pauseHandler);
        pipWindow.document.getElementById('pipWinStopBtn').addEventListener('click', stopHandler);

        // Sync initial state
        updateUIState(isPaused ? 'paused' : (mediaRecorder && mediaRecorder.state === 'recording' ? 'recording' : 'idle'));
        if (timerDisplay.textContent) {
            pipWindow.document.getElementById('pipTimerDisplay').textContent = timerDisplay.textContent;
        }

        // Sync Borders
        if (mediaRecorder && (mediaRecorder.state === 'recording' || mediaRecorder.state === 'paused')) {
            updateBorder(mediaRecorder.state);
        }

        // Listen for close
        pipWindow.addEventListener('pagehide', () => {
            // Clean up screen stream ref in this window just in case
            if (pipScreenVideo) pipScreenVideo.srcObject = null;
            pipWindow = null;
        });

    } catch (err) {
        console.error("Failed to open PiP window:", err);
    }
});


// Start Recording Logic
startBtn.addEventListener('click', async () => {
    try {
        // Reset state
        elapsedTime = 0;
        isPaused = false;

        // 1. Get Streams
        screenStream = await navigator.mediaDevices.getDisplayMedia({
            video: { mediaSource: "screen" },
            audio: true
        });

        screenStream.getVideoTracks()[0].onended = () => stopRecording();

        audioContext = new AudioContext();
        audioDestination = audioContext.createMediaStreamDestination();

        if (screenStream.getAudioTracks().length > 0) {
            const systemSource = audioContext.createMediaStreamSource(screenStream);
            const systemGain = audioContext.createGain();
            systemGain.gain.value = 1.0;
            systemSource.connect(systemGain).connect(audioDestination);
        }

        // Sync Screen Stream to PiP if already open
        if (pipWindow) {
            const pipScreen = pipWindow.document.getElementById('pipScreenVideo');
            if (pipScreen) pipScreen.srcObject = screenStream;
        }

        if (micToggle.checked) {
            try {
                micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                const micSource = audioContext.createMediaStreamSource(micStream);
                const micGain = audioContext.createGain();
                micGain.gain.value = 1.0;
                micSource.connect(micGain).connect(audioDestination);
            } catch (err) {
                console.warn("Mic error:", err);
            }
        }

        const tracks = [
            ...screenStream.getVideoTracks(),
            ...audioDestination.stream.getAudioTracks()
        ];
        combinedStream = new MediaStream(tracks);

        mediaRecorder = new MediaRecorder(combinedStream, { mimeType: 'video/webm; codecs=vp9' });

        mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) recordedChunks.push(event.data);
        };

        mediaRecorder.onstop = () => {
            const blob = new Blob(recordedChunks, { type: 'video/webm' });
            recordedChunks = [];
            const url = URL.createObjectURL(blob);
            previewVideo.src = url;
            previewVideo.classList.add('visible');
            placeholderText.style.display = 'none';
            cleanup();

            // Download
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = `recording-${new Date().toISOString()}.webm`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
        };

        mediaRecorder.start();
        updateUIState('recording');
        startTimer();

        // Optional: Auto open PiP on start if enabled/desired? 
        // For now, we rely on user clicking "Pop Out" or having it open.

    } catch (err) {
        console.error("Error starting:", err);
    }
});

// Pause Handler
const pauseHandler = () => {
    if (!mediaRecorder) return;

    if (mediaRecorder.state === 'recording') {
        mediaRecorder.pause();
        pauseTimer();
        updateUIState('paused');
    } else if (mediaRecorder.state === 'paused') {
        mediaRecorder.resume();
        startTimer();
        updateUIState('recording');
    }
};
pauseBtn.addEventListener('click', pauseHandler);
pipPauseBtn.addEventListener('click', pauseHandler);


// Stop Handlers
const stopHandler = () => stopRecording();
stopBtn.addEventListener('click', stopHandler);
pipStopBtn.addEventListener('click', stopHandler); // Works even if moved to PiP

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
        updateUIState('idle');
        stopTimer();
    }
}

function cleanup() {
    if (screenStream) screenStream.getTracks().forEach(track => track.stop());
    if (micStream) micStream.getTracks().forEach(track => track.stop());
    if (audioContext) audioContext.close();
}

function updateUIState(state) {
    // Reset buttons
    startBtn.disabled = true;
    stopBtn.disabled = true;
    pipStopBtn.disabled = true;
    pauseBtn.disabled = true;
    pipPauseBtn.disabled = true;
    micToggle.disabled = true;

    // Update Icons/Text based on state
    const pauseIcon = '<i class="fa-solid fa-pause"></i>';
    const playIcon = '<i class="fa-solid fa-play"></i>';

    const updatePipButton = (icon, title) => {
        if (pipWindow) {
            const btn = pipWindow.document.getElementById('pipWinPauseBtn');
            if (btn) {
                btn.innerHTML = icon;
                btn.title = title;
            }
        }
    };

    if (state === 'recording') {
        stopBtn.disabled = false;
        pipStopBtn.disabled = false;
        pauseBtn.disabled = false;
        pipPauseBtn.disabled = false;

        pauseBtn.innerHTML = `${pauseIcon} Pause`;
        updatePipButton(pauseIcon, "Pause");

        statusBadge.textContent = "Recording...";
        statusBadge.className = "status-badge recording";

    } else if (state === 'paused') {
        stopBtn.disabled = false;
        pipStopBtn.disabled = false;
        pauseBtn.disabled = false;
        pipPauseBtn.disabled = false;

        pauseBtn.innerHTML = `${playIcon} Resume`;
        updatePipButton(playIcon, "Resume");

        statusBadge.textContent = "Paused";
        statusBadge.className = "status-badge paused"; // You might need a .paused class in css
    } else {
        // IDLE
        startBtn.disabled = false;
        micToggle.disabled = false;
        statusBadge.textContent = "Ready";
        statusBadge.className = "status-badge";

        updatePipButton(pauseIcon, "Pause");
    }

    // Update Visibility logic (ensure Timer is visible if recording)
    updateOverlayVisibility();
}

// Draggable Logic (Works on main page)
// Note: When in PiP, the window itself is draggable by OS. 
// We only need DnD for the in-page overlay.
cameraContainer.addEventListener('mousedown', dragStart);

// ... existing drag code below ...
document.addEventListener('mousemove', drag);
document.addEventListener('mouseup', dragEnd);

function dragStart(e) {
    initialX = e.clientX - xOffset;
    initialY = e.clientY - yOffset;

    if (e.target === cameraContainer || cameraContainer.contains(e.target)) {
        isDragging = true;
    }
}

function drag(e) {
    if (isDragging) {
        e.preventDefault();
        currentX = e.clientX - initialX;
        currentY = e.clientY - initialY;

        xOffset = currentX;
        yOffset = currentY;

        setTranslate(currentX, currentY, cameraContainer);
    }
}

function dragEnd(e) {
    initialX = currentX;
    initialY = currentY;
    isDragging = false;
}

function setTranslate(xPos, yPos, el) {
    el.style.transform = `translate3d(${xPos}px, ${yPos}px, 0)`;
}
