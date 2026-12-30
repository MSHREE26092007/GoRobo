"use client";

import { motionStep } from "@/lib/scene-pacing";
import React, { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import {
  Camera,
  CameraOff,
  Upload,
  Sparkles,
  Zap,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  RefreshCw,
  ShoppingCart,
  CheckCircle2,
  ArrowRight,
  Cpu,
  Layers,
  Radio,
  Eye,
  Sliders,
  Scan,
  RotateCw,
  AlertCircle,
  FileImage,
  ChevronRight,
  Info,
} from "lucide-react";
import { useCart } from "@/components/cart-context";
import { useFlyToCartTrigger } from "@/components/motion/FlyToCartContext";
import { useAuth } from "@/components/auth-context";
import { type Product } from "@/lib/products";
import {
  DEFAULT_HARDWARE_PLAYER_MODE,
  HARDWARE_SAMPLES,
  INITIAL_HARDWARE_HUD_STATUS,
  type PlayerMode,
} from "@/lib/hardware-perception";
import {
  startComponentScanSound,
  playTargetLockSound,
  playComponentBlipSound,
  playScanErrorSound,
  playRadarPingSound,
  type ScannerSoundController,
} from "@/lib/scanner-audio";

interface HardwareDetection {
  componentName: string;
  category: string;
  confidence: number;
  description: string;
  specifications: {
    operatingVoltage: string;
    logicLevel: string;
    interfaces: string;
    keyChip: string;
    pinCount?: string;
  };
  pinoutTips: string;
  projectIdeas: string[];
  sampleImage?: string;
  boundingBox?: { x: number; y: number; width: number; height: number };
}

interface MatchedStoreProduct extends Product {
  formattedPrice: string;
}

export function AstraCinematicPlayer() {
  const [mode, setMode] = useState<PlayerMode>(DEFAULT_HARDWARE_PLAYER_MODE);
  const [isScanning, setIsScanning] = useState(false);
  const [continuousScan, setContinuousScan] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Vision detection state
  const [detection, setDetection] = useState<HardwareDetection | null>(null);
  const [matchedProducts, setMatchedProducts] = useState<MatchedStoreProduct[]>([]);
  const [capturedImagePreview, setCapturedImagePreview] = useState<string | null>(null);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
  const [addedProductId, setAddedProductId] = useState<string | null>(null);
  const [hudStatus, setHudStatus] = useState<string>(INITIAL_HARDWARE_HUD_STATUS);

  // DOM Refs
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraRequestedRef = useRef(false);

  const cart = useCart();
  const triggerFlyToCart = useFlyToCartTrigger();
  const { openAuthModal } = useAuth();

  // Audio & scan lifecycle refs
  const scanAudioRef = useRef<ScannerSoundController | null>(null);
  const isMutedRef = useRef(isMuted);
  const scanGenRef = useRef(0);
  const scanAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    isMutedRef.current = isMuted;
    if (isMuted) {
      scanAudioRef.current?.stop();
    }
  }, [isMuted]);

  useEffect(() => {
    return () => {
      scanGenRef.current += 1;
      scanAbortRef.current?.abort();
      scanAudioRef.current?.stop();
    };
  }, []);

  // ── Web Audio Synthesizer (Sci-Fi Cybernetic Hardware Perception Audio) ──
  const playSound = useCallback((type: "scan" | "lock" | "click") => {
    if (isMuted) return;
    if (type === "scan") {
      scanAudioRef.current?.stop();
      scanAudioRef.current = startComponentScanSound({ muted: isMuted });
    } else if (type === "lock") {
      scanAudioRef.current?.stop();
      playTargetLockSound({ muted: isMuted });
    } else {
      playComponentBlipSound({ muted: isMuted });
    }
  }, [isMuted]);

  const cameraAttemptRef = useRef(0);

  // ── Camera Stream Manager ───────────────────────────────────────────────────
  const stopCamera = useCallback(() => {
    cameraAttemptRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const turnOffCamera = useCallback(() => {
    cameraRequestedRef.current = false;
    setContinuousScan(false);
    setCameraError(null);
    stopCamera();
    setHudStatus(INITIAL_HARDWARE_HUD_STATUS);
  }, [stopCamera]);

  const startCamera = useCallback(async (facing: "environment" | "user" = "environment") => {
    stopCamera();
    const attemptId = ++cameraAttemptRef.current;
    setCameraError(null);
    setHudStatus("INITIALIZING OPTICS...");

    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        throw new Error("Camera API is not supported in this browser environment.");
      }

      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      };

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (constraintErr: any) {
        if (
          constraintErr?.name === "OverconstrainedError" ||
          constraintErr?.name === "ConstraintNotSatisfiedError" ||
          constraintErr?.name === "NotFoundError"
        ) {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw constraintErr;
        }
      }

      if (attemptId !== cameraAttemptRef.current || !cameraRequestedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }

      setCameraActive(true);
      setHudStatus("VISION SENSOR ONLINE");
    } catch (err: any) {
      if (attemptId !== cameraAttemptRef.current || !cameraRequestedRef.current) return;
      console.warn("[Astra Camera Notice]:", err?.message);
      setCameraActive(false);
      setCameraError(
        err?.name === "NotAllowedError"
          ? "Camera permission was denied. Allow Camera in your browser site settings, then click Yes, Turn On Camera."
          : err?.name === "NotFoundError"
            ? "No webcam was found on this device. You can try Instant Samples or Upload Photo below."
            : "Could not open camera stream. Try Instant Samples or Upload Photo mode."
      );
      setHudStatus("CAMERA STANDBY");
    }
  }, [stopCamera]);

  // Never auto-open the camera without explicit confirmation; only restart on lens flip while active.
  useEffect(() => {
    if (mode !== "camera") {
      cameraRequestedRef.current = false;
      stopCamera();
      return;
    }

    if (cameraRequestedRef.current) {
      startCamera(cameraFacing);
    }

    return () => {
      stopCamera();
    };
  }, [mode, cameraFacing, startCamera, stopCamera]);

  // ── Hardware Perception Execution ───────────────────────────────────────────
  const runHardwareDetection = async (payload: {
    image?: string;
    sampleId?: string;
    fileName?: string;
  }) => {
    const gen = ++scanGenRef.current;
    scanAbortRef.current?.abort();
    const controller = new AbortController();
    scanAbortRef.current = controller;

    setIsScanning(true);
    setHudStatus("AI VISION NEURAL SCANNING...");
    scanAudioRef.current?.stop();
    scanAudioRef.current = startComponentScanSound({ muted: isMuted });

    try {
      const res = await fetch("/api/ai/hardware-detect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        signal: controller.signal,
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (gen !== scanGenRef.current) return;

      if (res.status === 401 || data?.requireAuth) {
        scanAudioRef.current?.stop();
        setHudStatus("SIGN IN REQUIRED TO SCAN CUSTOM PHOTOS");
        openAuthModal();
        return;
      }

      if (!res.ok) throw new Error(data?.error || "Hardware detection request failed");

      if (data.success && data.detection) {
        scanAudioRef.current?.stop();
        setDetection(data.detection);
        setMatchedProducts(data.matchedProducts || []);
        setHudStatus(`TARGET LOCKED: ${data.detection.componentName.toUpperCase()}`);
        playTargetLockSound({ muted: isMuted });
      } else {
        scanAudioRef.current?.stop();
        setHudStatus("COMPONENT UNVERIFIED — RETRYING");
        playScanErrorSound({ muted: isMuted });
      }
    } catch (err: any) {
      if (err?.name === "AbortError" || gen !== scanGenRef.current) return;
      console.error("[Hardware Detection Error]:", err);
      scanAudioRef.current?.stop();
      setHudStatus("SCAN ERROR — TAP TO RETRY");
      playScanErrorSound({ muted: isMuted });
    } finally {
      if (gen === scanGenRef.current) {
        setIsScanning(false);
        scanAudioRef.current?.stop();
      }
    }
  };

  // ── Capture Frame from Camera ───────────────────────────────────────────────
  const captureFrameAndDetect = useCallback(() => {
    if (!videoRef.current || !cameraActive) return;

    try {
      const video = videoRef.current;
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);

      setCapturedImagePreview(dataUrl);
      setActiveSampleId(null);
      runHardwareDetection({ image: dataUrl });
    } catch (err) {
      console.error("[Capture error]:", err);
    }
  }, [cameraActive]);

  // Continuous scan loop
  useEffect(() => {
    if (!continuousScan || mode !== "camera" || !cameraActive) return;
    const interval = setInterval(() => {
      if (!isScanning) {
        captureFrameAndDetect();
      }
    }, 4500);
    return () => clearInterval(interval);
  }, [continuousScan, mode, cameraActive, isScanning, captureFrameAndDetect]);

  // ── Handle Sample Selection ─────────────────────────────────────────────────
  const handleSelectSample = (sampleId: string) => {
    playSound("click");
    setActiveSampleId(sampleId);
    setMode("samples");
    const sample = HARDWARE_SAMPLES.find((s) => s.id === sampleId);
    if (sample) {
      setCapturedImagePreview(sample.image);
    }
    runHardwareDetection({ sampleId });
  };

  // ── Handle Image File Upload ────────────────────────────────────────────────
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    playSound("click");
    setMode("upload");
    setActiveSampleId(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setCapturedImagePreview(dataUrl);
      runHardwareDetection({ image: dataUrl, fileName: file.name });
    };
    reader.readAsDataURL(file);
  };

  // ── Add to Cart Action ──────────────────────────────────────────────────────
  const handleAddToCart = (product: Product, button: HTMLElement) => {
    triggerFlyToCart(button, product.image, null, 1, isMuted);
    cart.addItem(product, 1);
    setAddedProductId(product.id);
    setTimeout(() => setAddedProductId(null), 3000);
  };

  // ── Reset / Scan Next ───────────────────────────────────────────────────────
  const handleResetScan = () => {
    playSound("click");
    scanGenRef.current += 1;
    scanAbortRef.current?.abort();
    setIsScanning(false);
    setDetection(null);
    setMatchedProducts([]);
    setCapturedImagePreview(null);
    setActiveSampleId(null);
    setHudStatus(cameraActive ? "READY FOR NEXT HARDWARE COMPONENT" : INITIAL_HARDWARE_HUD_STATUS);
  };

  // ── Mode 4: LiDAR Radar Canvas Sweep Animation ──────────────────────────────
  useEffect(() => {
    if (mode !== "radar") return;
    const canvas = radarCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    const width = (canvas.width = canvas.parentElement?.clientWidth || 800);
    const height = (canvas.height = canvas.parentElement?.clientHeight || 450);

    const points: { x: number; y: number; angle: number; dist: number }[] = [];
    for (let i = 0; i < 90; i++) {
      const angle = (i / 90) * Math.PI * 2;
      const dist = 80 + Math.sin(angle * 5) * 40 + Math.random() * 30;
      points.push({ x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, angle, dist });
    }

    let scanAngle = 0;
    let lastPing = 0;

    let previous = performance.now();
    const render = (now: number) => {
      ctx.fillStyle = "rgba(4, 9, 20, 0.4)";
      ctx.fillRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      scanAngle += 2.4 * motionStep((now - previous) / 1000);
      previous = now;

      const nowTs = Date.now();
      if (nowTs - lastPing > 2200) {
        lastPing = nowTs;
        playRadarPingSound({ muted: isMutedRef.current, volume: 0.22 });
      }

      // Range rings
      ctx.strokeStyle = "rgba(6, 182, 212, 0.15)";
      ctx.lineWidth = 1;
      [50, 100, 150].forEach((r) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Sweep Beam
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 170, scanAngle, scanAngle + 0.38);
      ctx.closePath();
      const sweepGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 170);
      sweepGrad.addColorStop(0, "rgba(6, 182, 212, 0.45)");
      sweepGrad.addColorStop(1, "rgba(16, 185, 129, 0.01)");
      ctx.fillStyle = sweepGrad;
      ctx.fill();

      // Points
      points.forEach((p) => {
        const px = cx + p.x;
        const py = cy + p.y;
        const diff = Math.abs(((p.angle - (scanAngle % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        const intensity = Math.max(0.15, 1 - diff * 1.8);
        ctx.beginPath();
        ctx.arc(px, py, intensity > 0.6 ? 3 : 1.8, 0, Math.PI * 2);
        ctx.fillStyle = intensity > 0.6 ? "#38bdf8" : "rgba(16, 185, 129, 0.35)";
        ctx.fill();
      });

      // Center Beacon
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#10b981";
      ctx.shadowColor = "#10b981";
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [mode]);

  // Reticle is ONLY shown when there is active visual content to overlay:
  // • camera mode + stream is live, OR
  // • samples/upload mode + an image has been loaded for analysis
  const shouldShowReticle =
    (mode === "camera" && cameraActive) ||
    ((mode === "samples" || mode === "upload") && !!capturedImagePreview);

  return (
    <div
      ref={containerRef}
      className="relative mx-auto max-w-5xl rounded-3xl border border-white/15 bg-black/95 overflow-hidden shadow-[0_20px_80px_rgba(0,0,0,0.85)] text-white select-none backdrop-blur-2xl transition-all"
    >
      {/* ── Mode Selection Header Bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-white/[0.03] px-4 sm:px-6 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
            <Scan className="size-4 animate-pulse" />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold tracking-tight text-white flex items-center gap-1.5">
              <span>Go RoBo Live AI Hardware Perception</span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-400 border border-emerald-500/30">
                LIVE
              </span>
            </div>
            <div className="text-[10px] font-mono text-white/50">
              Point your camera or pick a sample &middot; Instant component specs &amp; pricing
            </div>
          </div>
        </div>

        {/* Mode Switcher Pills */}
        <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/60 p-1 backdrop-blur-md">
          <button
            onClick={() => {
              playSound("click");
              if (mode !== "camera") {
                cameraRequestedRef.current = false;
                setMode("camera");
              }
            }}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-mono font-medium transition-all cursor-pointer ${
              mode === "camera"
                ? "bg-cyan-500 text-black font-bold shadow-md shadow-cyan-500/20"
                : "text-white/70 hover:text-white hover:bg-white/5"
            }`}
          >
            <Camera className="size-3.5" />
            <span>Camera</span>
          </button>

          <button
            onClick={() => {
              setMode("samples");
              playSound("click");
              if (!detection && !activeSampleId) {
                handleSelectSample("arduino-uno");
              }
            }}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-mono font-medium transition-all cursor-pointer ${
              mode === "samples"
                ? "bg-cyan-500 text-black font-bold shadow-md shadow-cyan-500/20"
                : "text-white/70 hover:text-white hover:bg-white/5"
            }`}
          >
            <Sparkles className="size-3.5" />
            <span>Instant Samples</span>
          </button>

          <button
            onClick={() => {
              playSound("click");
              fileInputRef.current?.click();
            }}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-mono font-medium transition-all cursor-pointer ${
              mode === "upload"
                ? "bg-cyan-500 text-black font-bold shadow-md shadow-cyan-500/20"
                : "text-white/70 hover:text-white hover:bg-white/5"
            }`}
          >
            <Upload className="size-3.5" />
            <span>Upload</span>
          </button>

          <button
            onClick={() => {
              setMode("radar");
              playSound("click");
            }}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-mono font-medium transition-all cursor-pointer ${
              mode === "radar"
                ? "bg-cyan-500 text-black font-bold shadow-md shadow-cyan-500/20"
                : "text-white/70 hover:text-white hover:bg-white/5"
            }`}
          >
            <Radio className="size-3.5" />
            <span>LiDAR Sim</span>
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileUpload}
      />

      {/* ── Main Viewfinder Stage (Aspect Video 16:9) ── */}
      <div className="relative aspect-video min-h-[360px] sm:min-h-[440px] w-full bg-black flex items-center justify-center overflow-hidden">
        {/* Sub-Stage 1: Real Camera Feed */}
        {mode === "camera" && (
          <div className="absolute inset-0 w-full h-full">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />

            {/* Camera Offline / Permission Required Notice */}
            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/95 p-6 text-center z-[100]">
                <div className="flex size-14 items-center justify-center rounded-2xl bg-white/5 border border-white/10 text-cyan-400 mb-3 shadow-[0_0_30px_rgba(6,182,212,0.15)]">
                  <Camera className="size-7" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-white mb-1.5">
                  Do you want to turn on the camera?
                </h3>
                <p className="text-xs text-white/60 max-w-md mb-5 leading-relaxed">
                  {cameraError ||
                    "Turn on your live camera to identify microcontrollers, sensors, motors, and ICs from your workbench — or keep the camera off and test with Instant Samples or Upload Photo."}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={() => {
                      cameraRequestedRef.current = true;
                      startCamera(cameraFacing);
                    }}
                    className="flex items-center gap-2 rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 hover:opacity-95 text-black px-5 py-2.5 text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-lg shadow-cyan-500/20"
                  >
                    <Camera className="size-3.5" />
                    <span>Yes, Turn On Camera</span>
                  </button>
                  <button
                    onClick={() => handleSelectSample("arduino-uno")}
                    className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 hover:bg-white/15 text-white px-5 py-2.5 text-xs font-bold transition-all active:scale-95 cursor-pointer"
                  >
                    <CameraOff className="size-3.5 text-white/70" />
                    <span>No, Use Instant Samples</span>
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-white/80 hover:text-white px-4 py-2.5 text-xs font-mono transition-all active:scale-95 cursor-pointer"
                  >
                    <Upload className="size-3.5" />
                    <span>Upload Photo</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Sub-Stage 2 & 3: Sample or Uploaded Image Viewfinder */}
        {(mode === "samples" || mode === "upload") && capturedImagePreview && (
          <div className="relative w-full h-full flex items-center justify-center bg-black">
            <div className="relative w-full h-full max-h-[420px] flex items-center justify-center p-6">
              <Image
                src={capturedImagePreview}
                alt="Detected Hardware Component"
                width={500}
                height={350}
                className="max-h-full max-w-full object-contain filter drop-shadow-[0_10px_35px_rgba(6,182,212,0.3)] transition-all"
                priority
                unoptimized
              />
            </div>
          </div>
        )}

        {/* Sub-Stage 4: LiDAR Radar Canvas */}
        {mode === "radar" && (
          <canvas ref={radarCanvasRef} className="absolute inset-0 w-full h-full block" />
        )}

        {/* ── Holographic Cybernetic HUD Overlay ── */}
        <div className="pointer-events-none absolute inset-0 z-[50] flex flex-col justify-between p-4 sm:p-6">
          {/* Top HUD Telemetry */}
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-black/70 px-3 py-1 backdrop-blur-md">
                <span
                  className={`size-2 rounded-full ${
                    cameraActive || capturedImagePreview ? "bg-emerald-400 animate-pulse" : "bg-cyan-400"
                  }`}
                />
                <span className="text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-300">
                  {hudStatus}
                </span>
              </div>

              {cameraActive && mode === "camera" && (
                <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-white/10 bg-black/70 px-2.5 py-1 backdrop-blur-md text-[10px] font-mono text-white/60">
                  <span>FACING:</span>
                  <span className="text-cyan-400 font-bold uppercase">{cameraFacing}</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-full border border-white/15 bg-black/70 px-3 py-1 text-[10px] sm:text-xs font-mono font-bold text-white/90 backdrop-blur-md">
                Go Robo Neural Engine v6.2
              </span>
            </div>
          </div>

          {/* Center Viewfinder Reticle & Laser Sweep (Only active when video or image is live) */}
          {shouldShowReticle && (
            <div className="relative my-auto flex items-center justify-center pointer-events-none">
              {/* Cyber Corner Brackets — border-cyan-400/40 keeps this div excluded from the dark card CSS override */}
              <div
                className="relative size-56 sm:size-72 border border-cyan-400/40 rounded-2xl flex items-center justify-center bg-transparent shadow-[inset_0_0_20px_rgba(6,182,212,0.06)]"
              >
                {/* Top-Left Corner */}
                <div className="absolute -top-1 -left-1 size-5 border-t-2 border-l-2 border-cyan-400" />
                {/* Top-Right Corner */}
                <div className="absolute -top-1 -right-1 size-5 border-t-2 border-r-2 border-cyan-400" />
                {/* Bottom-Left Corner */}
                <div className="absolute -bottom-1 -left-1 size-5 border-b-2 border-l-2 border-cyan-400" />
                {/* Bottom-Right Corner */}
                <div className="absolute -bottom-1 -right-1 size-5 border-b-2 border-r-2 border-cyan-400" />

                {/* Center Crosshairs */}
                <div className="size-2 rounded-full bg-cyan-400/90 shadow-[0_0_8px_#22d3ee]" />
                <div className="absolute w-8 h-[1px] bg-cyan-400/50" />
                <div className="absolute h-8 w-[1px] bg-cyan-400/50" />

                {/* Animated Laser Scan Bar & Holographic Glow */}
                {isScanning && (
                  <div className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_20px_#22d3ee] animate-vertical-scan pointer-events-none">
                    <div className="absolute -top-3 inset-x-0 h-7 bg-cyan-400/20 blur-sm pointer-events-none" />
                  </div>
                )}

                {/* Detected Bounding Box Tag */}
                {detection && (
                  <div className="absolute -bottom-7 left-1/2 -translate-x-1/2 rounded-full border border-emerald-500/40 bg-black/85 px-3 py-0.5 text-[10px] font-mono font-bold text-emerald-300 backdrop-blur-md whitespace-nowrap shadow-lg shadow-emerald-500/20">
                    LOCKED &middot; {Math.round(detection.confidence * 100)}% CONFIDENCE
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Bottom HUD Controls Bar */}
          <div className="pointer-events-auto flex items-center justify-between w-full">
            <div className="flex items-center gap-2">
              {mode === "camera" && cameraActive && (
                <>
                  <button
                    onClick={() => {
                      cameraRequestedRef.current = true;
                      playSound("click");
                      setCameraFacing((prev) => (prev === "environment" ? "user" : "environment"));
                    }}
                    className="flex items-center gap-1.5 rounded-full border border-white/20 bg-black/70 hover:bg-white/10 px-3 py-1.5 text-[11px] font-mono text-white backdrop-blur-md transition-all cursor-pointer active:scale-95"
                    title="Flip Camera (Front/Back)"
                  >
                    <RotateCw className="size-3 text-cyan-400" />
                    <span className="hidden sm:inline">Flip Camera</span>
                  </button>

                  <button
                    onClick={() => {
                      playSound("click");
                      setContinuousScan(!continuousScan);
                    }}
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-mono backdrop-blur-md transition-all cursor-pointer active:scale-95 ${
                      continuousScan
                        ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300 font-bold"
                        : "border-white/20 bg-black/70 text-white/70 hover:text-white"
                    }`}
                  >
                    <RefreshCw className={`size-3 ${continuousScan ? "animate-spin text-emerald-400" : ""}`} />
                    <span>Auto-Scan: {continuousScan ? "ON" : "OFF"}</span>
                  </button>

                  <button
                    onClick={() => {
                      playSound("click");
                      turnOffCamera();
                    }}
                    className="flex items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/15 hover:bg-red-500/25 px-3 py-1.5 text-[11px] font-mono font-bold text-red-300 backdrop-blur-md transition-all cursor-pointer active:scale-95"
                    title="Turn Off Camera"
                  >
                    <CameraOff className="size-3" />
                    <span>Turn Off Camera</span>
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsMuted(!isMuted)}
                className="flex size-8 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white hover:text-cyan-400 backdrop-blur-md transition-colors cursor-pointer"
                aria-label={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
              </button>

              <button
                onClick={() => {
                  playSound("click");
                  if (!document.fullscreenElement && containerRef.current) {
                    containerRef.current.requestFullscreen();
                    setIsFullscreen(true);
                  } else if (document.exitFullscreen) {
                    document.exitFullscreen();
                    setIsFullscreen(false);
                  }
                }}
                className="flex size-8 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white hover:text-cyan-400 backdrop-blur-md transition-colors cursor-pointer"
                aria-label="Toggle Fullscreen"
              >
                {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Interactive Instant Hardware Samples Strip ── */}
      <div className="border-t border-white/10 bg-white/[0.02] px-4 sm:px-6 py-3">
        <div className="flex items-center justify-between mb-2">
          <div className="text-[11px] font-mono uppercase tracking-wider text-white/60 flex items-center gap-1.5">
            <Sparkles className="size-3 text-cyan-400" />
            <span>Instant Hardware Test Samples (One-Click AI Analysis)</span>
          </div>
          {detection && (
            <button
              onClick={handleResetScan}
              className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300 underline cursor-pointer"
            >
              Reset / Scan Next
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
          {HARDWARE_SAMPLES.map((sample) => {
            const isSelected = activeSampleId === sample.id;
            return (
              <button
                key={sample.id}
                onClick={() => handleSelectSample(sample.id)}
                onMouseEnter={() => {
                  if (!isSelected) {
                    playComponentBlipSound({ muted: isMuted, volume: 0.35, frequency: 1100 });
                  }
                }}
                className={`flex flex-col items-start p-2.5 rounded-xl border transition-all text-left cursor-pointer active:scale-95 ${
                  isSelected
                    ? "border-cyan-400 bg-cyan-500/15 shadow-lg shadow-cyan-500/10"
                    : "border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10"
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <span className="text-base">{sample.icon}</span>
                  {isSelected && <span className="size-1.5 rounded-full bg-cyan-400 animate-ping" />}
                </div>
                <div className="text-xs font-bold text-white leading-tight truncate w-full">
                  {sample.label}
                </div>
                <div className="text-[10px] font-mono text-white/50 truncate w-full mt-0.5">
                  {sample.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Primary Action Bar (Scan Now + Turn Off Camera) ── */}
      {mode === "camera" && cameraActive && (
        <div className="border-t border-white/10 bg-black/80 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={captureFrameAndDetect}
            disabled={isScanning}
            className="group flex items-center gap-2.5 rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 text-black hover:opacity-95 px-8 py-3 text-xs sm:text-sm font-bold shadow-xl shadow-cyan-500/20 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <Camera className="size-4 transition-transform group-hover:scale-110" />
            <span>{isScanning ? "Analyzing Hardware Optics..." : "Detect Hardware Now"}</span>
          </button>

          <button
            onClick={() => {
              playSound("click");
              turnOffCamera();
            }}
            className="flex items-center gap-2 rounded-full border border-red-500/40 bg-red-500/15 hover:bg-red-500/25 text-red-200 px-6 py-3 text-xs sm:text-sm font-bold transition-all active:scale-95 cursor-pointer"
          >
            <CameraOff className="size-4" />
            <span>Turn Off Camera</span>
          </button>
        </div>
      )}

      {/* ── Holographic Hardware Perception Result Card ── */}
      {detection && (
        <div className="border-t border-cyan-500/30 bg-gradient-to-b from-cyan-950/40 via-black to-black p-4 sm:p-6 transition-all">
          <div className="flex flex-col lg:flex-row gap-6 items-start justify-between">
            {/* Left Column: Specs & Identification */}
            <div className="flex-1 space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-3 py-1 text-xs font-mono font-bold text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5" />
                  <span>IDENTIFIED &middot; {Math.round(detection.confidence * 100)}% CONFIDENCE</span>
                </span>
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-mono text-white/70">
                  {detection.category}
                </span>
              </div>

              <div>
                <h3 className="text-lg sm:text-xl font-black text-white tracking-tight flex items-center gap-2">
                  <Cpu className="size-5 text-cyan-400" />
                  <span>{detection.componentName}</span>
                </h3>
                <p className="text-xs sm:text-sm text-white/80 leading-relaxed mt-1">
                  {detection.description}
                </p>
              </div>

              {/* Technical Specifications Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <div className="text-[10px] font-mono uppercase text-white/50">Operating Voltage</div>
                  <div className="text-xs font-bold text-white mt-0.5 truncate">
                    {detection.specifications.operatingVoltage}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <div className="text-[10px] font-mono uppercase text-white/50">Logic Level</div>
                  <div className="text-xs font-bold text-cyan-400 mt-0.5 truncate">
                    {detection.specifications.logicLevel}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <div className="text-[10px] font-mono uppercase text-white/50">Interfaces</div>
                  <div className="text-xs font-bold text-white mt-0.5 truncate">
                    {detection.specifications.interfaces}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <div className="text-[10px] font-mono uppercase text-white/50">Core IC / Driver</div>
                  <div className="text-xs font-bold text-emerald-400 mt-0.5 truncate">
                    {detection.specifications.keyChip}
                  </div>
                </div>
              </div>

              {/* Pinout & Wiring Tip Callout */}
              <div className="rounded-2xl border border-cyan-500/30 bg-cyan-950/20 p-3.5 flex items-start gap-3">
                <Zap className="size-4 text-cyan-400 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <strong className="text-cyan-300 font-semibold font-mono">Pinout &amp; Wiring Tip: </strong>
                  <span className="text-white/90">{detection.pinoutTips}</span>
                </div>
              </div>
            </div>

            {/* Right Column: Direct Matching GoRobo Store Products */}
            <div className="w-full lg:w-80 shrink-0 flex flex-col gap-3">
              <div className="text-xs font-mono uppercase tracking-wider text-white/70 flex items-center justify-between">
                <span>Matching Store Inventory</span>
                <span className="text-cyan-400 font-bold">{matchedProducts.length} Available</span>
              </div>

              {matchedProducts.length > 0 ? (
                <div className="space-y-2.5">
                  {matchedProducts.map((product) => {
                    const isAdded = addedProductId === product.id;
                    return (
                      <div
                        key={product.id}
                        className="rounded-2xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] p-3 transition-all flex flex-col gap-2.5"
                      >
                        <div className="flex items-center gap-3">
                          <div className="relative size-12 shrink-0 rounded-lg bg-white/10 overflow-hidden flex items-center justify-center p-1">
                            <Image
                              src={product.image || "/images/products/_placeholder.svg"}
                              alt={product.name}
                              width={48}
                              height={48}
                              className="object-contain max-h-full max-w-full"
                              unoptimized
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-bold text-white truncate" title={product.name}>
                              {product.name}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-xs font-mono font-bold text-cyan-400">
                                {product.formattedPrice || `₹${product.price}`}
                              </span>
                              <span className="text-[10px] font-mono text-emerald-400">
                                {product.inStock ? "● Available" : "Unavailable"}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* 1-Click Add To Cart */}
                        <button
                          onClick={(e) => handleAddToCart(product, e.currentTarget)}
                          className={`w-full flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-bold transition-all active:scale-95 cursor-pointer ${
                            isAdded
                              ? "bg-emerald-500 text-black font-extrabold shadow-lg shadow-emerald-500/20"
                              : "bg-white text-black hover:bg-white/90 shadow-md"
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <CheckCircle2 className="size-3.5" />
                              <span>Added to Cart!</span>
                            </>
                          ) : (
                            <>
                              <ShoppingCart className="size-3.5" />
                              <span>Add to Cart &middot; {product.formattedPrice || `₹${product.price}`}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-xs text-white/60">
                  Direct item match in catalog. Use search to view custom variations.
                </div>
              )}

              <button
                onClick={handleResetScan}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 py-2 text-xs font-mono text-white/80 transition-all cursor-pointer"
              >
                <RefreshCw className="size-3" />
                <span>Scan Another Hardware Component</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
