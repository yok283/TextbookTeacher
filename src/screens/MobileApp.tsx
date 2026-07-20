import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import StatusPill from "../components/StatusPill";
import { useRoom } from "../hooks/useRoom";
import { getRoomId, imageFileToDataUrl } from "../lib/session";
import type { ServerMessage } from "../types";

export default function MobileApp() {
  const roomId = useMemo(getRoomId, []);
  const [videoReady, setVideoReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [status, setStatus] = useState("Connecting…");
  const [sending, setSending] = useState(false);
  const [lessonComplete, setLessonComplete] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const handleMessage = useCallback((message: ServerMessage) => {
    if (message.type === "joined") setStatus(message.peerPresent ? "Connected to the lesson desk" : "Waiting for the lesson desk…");
    if (message.type === "peer") setStatus(message.connected ? "Connected to the lesson desk" : "Lesson desk disconnected. Reconnecting…");
    if (message.type === "analysis-status") {
      setSending(message.status === "processing");
      if (message.status === "error") setStatus(message.message ?? "The analysis could not be completed");
    }
    if (message.type === "analysis") {
      setLessonComplete(true);
      setStatus(message.source === "codex" ? "The lesson has started on the desktop" : "A recapture guide is shown on the desktop");
    }
  }, []);
  const { connection, peerPresent, send } = useRoom("mobile", roomId, handleMessage);
  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };
  const startCamera = async () => {
    setSelectedImageUrl("");
    setVideoReady(false);
    setCameraError("");
    if (!window.isSecureContext && !["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)) {
      setCameraError("This HTTP page cannot request phone camera access. Open the HTTPS phone URL shown on the desktop.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("This browser cannot use the camera. Open the HTTPS URL in the latest Safari or Chrome.");
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("Camera video element is not ready");
      video.srcObject = stream;
      await video.play();
      setVideoReady(true);
    } catch {
      stopCamera();
      setCameraError("The camera could not start. Check browser permission and reopen the HTTPS URL.");
    }
  };
  useEffect(() => { void startCamera(); return stopCamera; }, []);
  const captureCameraFrame = (quality = 0.78) => {
    const video = videoRef.current; const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) return "";
    canvas.width = Math.min(video.videoWidth, 1280);
    canvas.height = Math.round(canvas.width * (video.videoHeight / video.videoWidth));
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  };
  const captureAndSend = () => {
    const dataUrl = captureCameraFrame();
    if (!dataUrl) {
      setCameraError("The camera image is not ready yet. Wait a moment and try again.");
      return;
    }
    const capturedAt = Date.now();
    setSelectedImageUrl(dataUrl);
    setVideoReady(false);
    setCameraError("");
    setLessonComplete(false);
    stopCamera();
    if (send({ type: "frame", roomId, dataUrl, capturedAt })) {
      setStatus("Captured and sent to the lesson desk");
    } else {
      setStatus("Captured. Waiting for the lesson desk…");
    }
  };
  const handleMobileImageSelection = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await imageFileToDataUrl(file);
      setSelectedImageUrl(dataUrl);
      setVideoReady(false);
      setCameraError("");
      setLessonComplete(false);
      stopCamera();
      setStatus("The selected image was sent to the lesson desk");
      if (!send({ type: "frame", roomId, dataUrl, capturedAt: Date.now() })) {
        setStatus("Waiting for the lesson desk…");
      }
    } catch {
      setCameraError("The image could not be loaded. Choose a JPEG, PNG, or WebP file.");
    }
  };
  const analyze = () => {
    if (selectedImageUrl) {
      setSending(true);
      setLessonComplete(false);
      setStatus("Analyzing the selected image…");
      if (!send({ type: "analyze", roomId, dataUrl: selectedImageUrl })) {
        setSending(false);
        setStatus("Waiting for the lesson desk…");
      }
      return;
    }
    const dataUrl = captureCameraFrame();
    if (!dataUrl) return;
    setSending(true);
    setLessonComplete(false);
    setStatus("Analyzing the page…");
    if (!send({ type: "analyze", roomId, dataUrl })) {
      setSending(false);
      setStatus("Waiting for the lesson desk…");
    }
  };
  return <div className="app-shell mobile-shell"><div className="mobile-brand"><span className="brand-mark">T</span><div><strong>Textbook Teacher</strong><small>phone scanner</small></div><StatusPill tone={connection === "connected" ? "green" : "amber"}>{connection === "connected" ? "Connected" : "Connecting…"}</StatusPill></div><main className="mobile-main"><div className="mobile-intro"><span className="eyebrow">ROOM {roomId}</span><h1>Frame the page.<br /><em>We teach from it.</em></h1><p>{status}</p></div><div className="camera-card"><div className="camera-window">{selectedImageUrl ? <img className="camera-image-preview" src={selectedImageUrl} alt="Captured textbook page" /> : <video ref={videoRef} className={videoReady ? "camera-video" : "camera-video camera-video-hidden"} playsInline muted />}{!videoReady && !selectedImageUrl && <div className="camera-placeholder"><span>SCAN</span><strong>Preparing camera</strong></div>}<div className="camera-corners" /><div className={`camera-label ${selectedImageUrl ? "camera-label-captured" : ""}`}>{selectedImageUrl ? "CAPTURED FRAME" : "LIVE CAMERA"}</div><div className="camera-guide-copy">{selectedImageUrl ? "This still image was sent to the desktop" : "Keep all four page corners visible"}</div></div><canvas ref={canvasRef} hidden /><div className="camera-actions"><input ref={imageInputRef} type="file" accept="image/*" hidden onChange={handleMobileImageSelection} />{selectedImageUrl ? <button className="button button-primary button-large" onClick={analyze} disabled={sending}>{sending ? "Analyzing…" : "Analyze this image"}</button> : <button className="button button-primary button-large" onClick={captureAndSend} disabled={!videoReady}>Capture &amp; send</button>}<button className="button button-ghost" onClick={() => imageInputRef.current?.click()} disabled={sending}>Choose photo</button>{selectedImageUrl && <button className="button button-ghost" onClick={() => void startCamera()} disabled={sending}>Retake</button>}</div></div>{cameraError && <div className="mobile-alert"><span>!</span>{cameraError}</div>}<div className="mobile-steps"><div className="mobile-step active"><span>01</span><strong>Frame</strong></div><i /><div className={`mobile-step ${peerPresent ? "active" : ""}`}><span>02</span><strong>Send</strong></div><i /><div className={`mobile-step ${lessonComplete ? "active" : ""}`}><span>03</span><strong>Learn</strong></div></div></main><footer className="mobile-footer">Watch the tutor on the desktop lesson desk</footer></div>;
}
