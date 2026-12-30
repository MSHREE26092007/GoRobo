"use client";

import { motionStep } from "@/lib/scene-pacing";
import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Zap, 
  Radio, 
  ArrowRight, 
  Sparkles, 
  Truck, 
  ShieldCheck, 
  CheckCircle2,
  Navigation,
  Loader2,
  MapPin,
  AlertCircle,
  Film
} from "lucide-react";
import { useExpressMode } from "@/components/motion/ExpressModeContext";
import { VideoMotionModal } from "@/components/media/VideoMotionModal";
import { useDeliveryLocation } from "@/components/location/DeliveryLocationContext";
import { 
  requestBrowserLocation, 
  resolveNearestHub, 
  getSavedLocation, 
  type GeoCoordinates, 
  type HubDistanceMatch,
  calculateDistanceKm
} from "@/lib/geolocation";
import { deliveryTimeText } from "@/lib/store-facts";

interface ChennaiZone {
  id: string;
  name: string;
  pincode: string;
  angle: number; // angle for radar plotting
  radius: number; // 0 to 1 relative radius
  lat: number;
  lon: number;
}

const CHENNAI_ZONES: ChennaiZone[] = [
  { id: "guindy", name: "Guindy Hub", pincode: "600032", angle: 35, radius: 0.35, lat: 13.0067, lon: 80.2025 },
  { id: "annanagar", name: "Anna Nagar", pincode: "600040", angle: 120, radius: 0.55, lat: 13.0850, lon: 80.2101 },
  { id: "omr", name: "OMR Tech Corridor", pincode: "600097", angle: 210, radius: 0.70, lat: 12.9249, lon: 80.2285 },
  { id: "tnagar", name: "T. Nagar", pincode: "600017", angle: 280, radius: 0.30, lat: 13.0418, lon: 80.2341 },
  { id: "velachery", name: "Velachery / IIT-M", pincode: "600042", angle: 175, radius: 0.45, lat: 12.9815, lon: 80.218 },
  { id: "tambaram", name: "Tambaram", pincode: "600045", angle: 320, radius: 0.85, lat: 12.9249, lon: 80.1275 },
];

export function BuzzRadarHero() {
  const [isExpanded, setIsExpanded] = useState(false);
  const [selectedZone, setSelectedZone] = useState<ChennaiZone>(CHENNAI_ZONES[0]);
  const [activeStage, setActiveStage] = useState<number>(1);
  const [expressShockwaveActive, setExpressShockwaveActive] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const {
    hubMatch: globalHubMatch,
    isLocationChosen,
    detectCurrentLocation: globalDetectLocation,
    selectAreaPreset,
    openLocationModal,
  } = useDeliveryLocation();

  // Live GPS state
  const [userCoords, setUserCoords] = useState<GeoCoordinates | null>(null);
  const [locationMatch, setLocationMatch] = useState<HubDistanceMatch | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [showPackagingModal, setShowPackagingModal] = useState(false);

  const { setIsExpressPreview, isExpressPreview } = useExpressMode();

  // Sync with global delivery location
  useEffect(() => {
    if (isLocationChosen) {
      setLocationMatch(globalHubMatch);
      const matchingZone = CHENNAI_ZONES.find((z) => z.id === globalHubMatch.nearestHub.id);
      if (matchingZone) {
        setSelectedZone(matchingZone);
      }
    }
  }, [globalHubMatch, isLocationChosen]);

  // Restore saved location if already authorized
  useEffect(() => {
    const cached = getSavedLocation();
    if (cached) {
      setUserCoords(cached);
      const match = resolveNearestHub(cached);
      setLocationMatch(match);
      const matchingZone = CHENNAI_ZONES.find((z) => z.id === match.nearestHub.id);
      if (matchingZone) {
        setSelectedZone(matchingZone);
      }
    }
  }, []);

  // Sync internal shockwave with global catalog express preview
  useEffect(() => {
    setExpressShockwaveActive(isExpressPreview);
  }, [isExpressPreview]);

  const handleToggleShockwave = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !expressShockwaveActive;
    setExpressShockwaveActive(next);
    setIsExpressPreview(next);
  };

  // Browser Geolocation Detection Handler
  const handleDetectLocation = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setIsLocating(true);
    setLocationError(null);
    try {
      await globalDetectLocation();
      setIsExpanded(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Location access failed. Please enable location permissions.";
      setLocationError(msg);
    } finally {
      setIsLocating(false);
    }
  };

  // Canvas Radar Sweep Animation (Paused when collapsed or out of viewport)
  useEffect(() => {
    if (!isExpanded) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let sweepAngle = 0;
    let isIntersecting = true;

    let previous = performance.now();
    const render = (now: number) => {
      if (!isIntersecting) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      const maxRadius = Math.min(centerX, centerY) - 10;

      // Draw Concentric Radar Rings
      ctx.strokeStyle = "rgba(16, 185, 129, 0.15)";
      ctx.lineWidth = 1;
      [0.3, 0.6, 1.0].forEach((ratio) => {
        ctx.beginPath();
        ctx.arc(centerX, centerY, maxRadius * ratio, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Draw Crosshairs
      ctx.beginPath();
      ctx.moveTo(centerX - maxRadius, centerY);
      ctx.lineTo(centerX + maxRadius, centerY);
      ctx.moveTo(centerX, centerY - maxRadius);
      ctx.lineTo(centerX, centerY + maxRadius);
      ctx.stroke();

      // Draw Rotating Sweep Beam
      sweepAngle += 1.8 * motionStep((now - previous) / 1000);
      previous = now;
      const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, maxRadius);
      gradient.addColorStop(0, "rgba(16, 185, 129, 0.35)");
      gradient.addColorStop(1, "rgba(16, 185, 129, 0)");

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.arc(centerX, centerY, maxRadius, sweepAngle, sweepAngle + 0.6);
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();
      ctx.restore();

      // Draw Chennai Central Warehouse Node (Center)
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.arc(centerX, centerY, 5, 0, Math.PI * 2);
      ctx.fill();

      // Draw Zone Nodes
      CHENNAI_ZONES.forEach((zone) => {
        const rad = (zone.angle * Math.PI) / 180;
        const x = centerX + Math.cos(rad) * maxRadius * zone.radius;
        const y = centerY + Math.sin(rad) * maxRadius * zone.radius;
        const isSelected = zone.id === selectedZone.id;

        // Draw trajectory line if selected
        if (isSelected) {
          ctx.strokeStyle = "rgba(245, 158, 11, 0.8)";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(centerX, centerY);
          ctx.lineTo(x, y);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Node circle
        ctx.fillStyle = isSelected ? "#f59e0b" : "#10b981";
        ctx.beginPath();
        ctx.arc(x, y, isSelected ? 6 : 4, 0, Math.PI * 2);
        ctx.fill();

        // Pulsing ring for selected
        if (isSelected) {
          ctx.strokeStyle = "rgba(245, 158, 11, 0.6)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x, y, 12, 0, Math.PI * 2);
          ctx.stroke();
        }
      });

      // DRAW LIVE USER GPS TARGET NODE (IF DETECTED)
      if (userCoords) {
        // Calculate relative coordinates offset from Guindy Central (13.0067, 80.2025)
        const dLat = userCoords.latitude - 13.0067;
        const dLon = userCoords.longitude - 80.2025;
        const distKm = locationMatch ? locationMatch.distanceKm : calculateDistanceKm(userCoords.latitude, userCoords.longitude, 13.0067, 80.2025);
        
        // Relative angle: north is up (-Y), east is right (+X)
        const userAngleRad = Math.atan2(-dLat, dLon);
        const userRadiusRel = Math.min(0.92, Math.max(0.20, (distKm / 35) * 0.85));

        const userX = centerX + Math.cos(userAngleRad) * maxRadius * userRadiusRel;
        const userY = centerY + Math.sin(userAngleRad) * maxRadius * userRadiusRel;

        // Draw dashed trajectory line to selected hub
        const targetRad = (selectedZone.angle * Math.PI) / 180;
        const targetX = centerX + Math.cos(targetRad) * maxRadius * selectedZone.radius;
        const targetY = centerY + Math.sin(targetRad) * maxRadius * selectedZone.radius;

        ctx.strokeStyle = "rgba(6, 182, 212, 0.8)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(targetX, targetY);
        ctx.lineTo(userX, userY);
        ctx.stroke();
        ctx.setLineDash([]);

        // User target glowing dot
        ctx.fillStyle = "#06b6d4";
        ctx.beginPath();
        ctx.arc(userX, userY, 5, 0, Math.PI * 2);
        ctx.fill();

        // Pulsing target ring
        const pulse = (Date.now() % 1400) / 1400;
        ctx.strokeStyle = `rgba(6, 182, 212, ${1 - pulse})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(userX, userY, 6 + pulse * 10, 0, Math.PI * 2);
        ctx.stroke();

        // Label
        ctx.fillStyle = "#22d3ee";
        ctx.font = "bold 9px monospace";
        ctx.fillText("YOU", userX + 8, userY + 3);
      }

      animationFrameId = requestAnimationFrame(render);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isIntersecting = entry.isIntersecting;
        if (entry.isIntersecting) {
          cancelAnimationFrame(animationFrameId);
          animationFrameId = requestAnimationFrame(render);
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);

    animationFrameId = requestAnimationFrame(render);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(animationFrameId);
    };
  }, [isExpanded, selectedZone, userCoords, locationMatch]);

  return (
    <div className="w-full max-w-7xl mx-auto px-1 sm:px-4 py-4 font-sans">
      {/* EXPRESS CATALOG SHOCKWAVE WRAPPER */}
      <div className={`relative transition-all duration-700 ${expressShockwaveActive ? "ring-2 ring-amber-500/80 rounded-2xl p-1 bg-amber-500/5 shadow-[0_0_50px_rgba(245,158,11,0.15)]" : ""}`}>
        
        {/* 4-PILL VALUE PROP STRIP (EXPANDABLE BENTO) */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4">
          
          {/* BUZZ DELIVERY CARD (EXPANDABLE HERO) */}
          <motion.div
            layout
            onClick={() => setIsExpanded(!isExpanded)}
            className={`md:col-span-2 relative overflow-hidden rounded-2xl bg-slate-900/90 border border-amber-500/30 p-5 cursor-pointer shadow-xl backdrop-blur-md transition-all group hover:border-amber-500/60 ${
              isExpanded ? "ring-2 ring-amber-500/50 bg-slate-900" : ""
            }`}
          >
            {/* Ambient Glow */}
            <div className="absolute -right-10 -top-10 w-40 h-40 bg-amber-500/10 rounded-full blur-3xl pointer-events-none group-hover:bg-amber-500/20 transition-all" />

            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between relative z-10 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-inner shrink-0">
                  <Zap className="w-6 h-6 animate-pulse" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      Chennai only
                    </span>
                    {locationMatch && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center gap-1">
                        <Navigation className="w-3 h-3 text-cyan-400" />
                        Nearest hub: {locationMatch.nearestHub.name}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-white tracking-tight mt-0.5 flex flex-wrap items-center gap-2">
                    Buzz Delivery
                    <span className="text-xs font-bold text-amber-400 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded">
                      {deliveryTimeText("buzz")}
                    </span>
                  </h3>
                </div>
              </div>

              {/* ACTION BUTTONS (GPS LOCATE + RADAR TOGGLE) */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openLocationModal}
                  title="Choose your area"
                  className="hidden sm:flex text-xs font-medium items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 transition-all cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Set area</span>
                </button>

                <button
                  type="button"
                  onClick={handleDetectLocation}
                  title="Find the hub nearest to you"
                  className={`text-xs font-medium flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-all cursor-pointer ${
                    locationMatch 
                      ? "bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border-cyan-500/40" 
                      : "bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/30"
                  }`}
                >
                  {isLocating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span className="hidden sm:inline">Locating...</span>
                    </>
                  ) : (
                    <>
                      <Navigation className="w-3.5 h-3.5" />
                      <span>{locationMatch ? "Location set" : "Detect Location"}</span>
                    </>
                  )}
                </button>
                <button 
                  type="button"
                  className="text-xs text-amber-400 font-medium flex items-center gap-1 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 rounded-lg border border-amber-500/30 transition-all cursor-pointer"
                >
                  {isExpanded ? "Collapse" : "Hub map"}
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-300 mt-3 relative z-10">
              Express two-wheeler delivery inside Chennai, including Guindy, Anna Nagar, OMR, T. Nagar and Tambaram.
            </p>

            {/* EXPANDED RADAR & TIMELINE CONTENT */}
            <AnimatePresence>
              {isExpanded && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.4, ease: "easeInOut" }}
                  className="mt-5 pt-5 border-t border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-6 relative z-10 overflow-hidden"
                >
                  {/* LEFT: CANVAS RADAR & ZONE SELECTOR */}
                  <div className="bg-slate-950/80 rounded-xl p-4 border border-slate-800 flex flex-col items-center">
                    <div className="w-full flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-emerald-400 flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5" /> Chennai hubs
                      </span>
                      <span className="text-[10px] text-slate-400">Centre: Guindy</span>
                    </div>

                    {/* Radar Canvas */}
                    <div className="relative w-48 h-48 my-2">
                      <canvas
                        ref={canvasRef}
                        width={192}
                        height={192}
                        className="w-full h-full rounded-full bg-slate-900 border border-emerald-500/20 shadow-inner"
                      />
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                      </div>
                    </div>

                    {/* GPS Feedback Pill */}
                    {locationMatch ? (
                      <div className="w-full mt-2 p-2 rounded-lg bg-cyan-950/50 border border-cyan-500/30 text-[11px] text-cyan-300 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-medium truncate">
                          <Navigation className="w-3 h-3 text-cyan-400 shrink-0" />
                          <span className="truncate">Nearest hub: {locationMatch.nearestHub.name}, about {locationMatch.distanceKm} km</span>
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              openLocationModal()
                            }}
                            className="rounded bg-cyan-500/20 hover:bg-cyan-500/35 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200 border border-cyan-400/30 cursor-pointer"
                          >
                            Map
                          </button>
                        </div>
                      </div>
                    ) : locationError ? (
                      <div className="w-full mt-2 p-2 rounded-lg bg-red-950/40 border border-red-500/30 text-[11px] text-red-300 flex items-center justify-between">
                        <span className="flex items-center gap-1.5 truncate">
                          <AlertCircle className="w-3 h-3 text-red-400 shrink-0" />
                          {locationError}
                        </span>
                        <button
                          onClick={handleDetectLocation}
                          className="text-[10px] underline hover:text-white shrink-0 ml-2"
                        >
                          Retry
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={handleDetectLocation}
                        className="w-full mt-2 p-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-400 hover:text-white hover:border-slate-700 flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                      >
                        <Navigation className="w-3 h-3 text-amber-400" />
                        <span>Use my location to find the nearest hub</span>
                      </button>
                    )}

                    {/* Zone Selector Pills */}
                    <div className="w-full grid grid-cols-3 gap-1.5 mt-3">
                      {CHENNAI_ZONES.map((zone) => (
                        <button
                          key={zone.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedZone(zone);
                            selectAreaPreset(zone.id);
                          }}
                          className={`text-[11px] px-2 py-1.5 rounded-lg border transition-all text-center truncate cursor-pointer ${
                            selectedZone.id === zone.id
                              ? "bg-amber-500/20 border-amber-500 text-amber-300 font-semibold shadow-sm"
                              : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
                          }`}
                        >
                          {zone.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* RIGHT: 3-STAGE FULFILLMENT TIMELINE */}
                  <div className="flex flex-col justify-between bg-slate-950/80 rounded-xl p-4 border border-slate-800">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-semibold text-white tracking-wide">
                          How Buzz Delivery works
                        </span>
                        <span className="text-xs text-amber-400 font-mono font-bold bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded">
                          {selectedZone.name}
                        </span>
                      </div>

                      {/* Timeline Steps */}
                      <div className="space-y-3">
                        {[
                          { step: 1, title: "1. Packed", desc: "We collect and pack your parts." },
                          { step: 2, title: "2. On its way", desc: "A two-wheeler rider picks up your order." },
                          { step: 3, title: "3. At your door", desc: "The rider hands your order over at your address." },
                        ].map((s) => (
                          <div
                            key={s.step}
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveStage(s.step);
                            }}
                            className={`p-2.5 rounded-lg border transition-all cursor-pointer ${
                              activeStage === s.step
                                ? "bg-amber-500/15 border-amber-500/50 text-white"
                                : "bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-amber-400">{s.title}</span>
                              <CheckCircle2 className={`w-3.5 h-3.5 ${activeStage === s.step ? "text-amber-400" : "text-slate-600"}`} />
                            </div>
                            <p className="text-[11px] text-slate-300 mt-0.5">{s.desc}</p>
                          </div>
                        ))}
                      </div>

                      {/* Interactive ESD Packaging Visual Preview when Step 1 is Active */}
                      {activeStage === 1 && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="mt-3 overflow-hidden rounded-xl border border-amber-500/40 bg-black/60 relative group"
                        >
                          <div className="relative aspect-video w-full overflow-hidden">
                            <img
                              src="/images/esd-packaging-dispatch.jpg"
                              alt="Parts packed in anti-static bags"
                              className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/20" />
                            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[10px]">
                              <span className="flex items-center gap-1 font-mono font-bold text-emerald-400 bg-black/85 px-2 py-0.5 rounded border border-emerald-500/30">
                                <ShieldCheck className="w-3 h-3 text-emerald-400" /> Packing
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setShowPackagingModal(true);
                                }}
                                className="flex items-center gap-1 font-semibold text-amber-300 hover:text-white bg-amber-500/20 hover:bg-amber-500/30 px-2 py-0.5 rounded border border-amber-500/40 cursor-pointer"
                              >
                                <Film className="w-3 h-3" /> Watch packing
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </div>

                    {/* Express Catalog Shockwave Toggle inside Banner */}
                    <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between">
                      <span className="text-xs text-slate-300 font-medium">Highlight Buzz items</span>
                      <button
                        onClick={handleToggleShockwave}
                        className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                          expressShockwaveActive
                            ? "bg-amber-500 text-slate-950 font-bold shadow-lg"
                            : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {expressShockwaveActive ? "Highlighted ⚡" : "⚡ Show Buzz items"}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* NORMAL DELIVERY CARD */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 shadow-xl backdrop-blur-md flex flex-col justify-between hover:border-blue-500/40 transition-all group">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <Truck className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </div>
              <div>
                <span className="text-xs text-slate-400">Pan-India Courier</span>
                <h4 className="text-sm font-bold text-white">Normal Delivery</h4>
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">
              Courier delivery across India. {deliveryTimeText("normal")}.
            </p>
            <div className="mt-3 text-[11px] text-blue-400 font-medium flex items-center gap-1">
              View transit zones <ArrowRight className="w-3 h-3" />
            </div>
          </div>

          {/* 2% OFF EVERY ORDER CARD */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 shadow-xl backdrop-blur-md flex flex-col justify-between hover:border-emerald-500/40 transition-all group">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <ShieldCheck className="w-5 h-5 group-hover:scale-110 transition-transform" />
              </div>
              <div>
                <span className="text-xs text-slate-400">Maker Discount</span>
                <h4 className="text-sm font-bold text-white">2% Off Every Order</h4>
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">
              Automatic checkout savings on all hardware modules and sensor kits.
            </p>
            <div className="mt-3 text-[11px] text-emerald-400 font-medium flex items-center gap-1">
              Active on cart <CheckCircle2 className="w-3 h-3" />
            </div>
          </div>

        </div>

      </div>

      {/* Packing preview */}
      <VideoMotionModal
        isOpen={showPackagingModal}
        onClose={() => setShowPackagingModal(false)}
        title="How we pack your order"
        subtitle="Packing animation"
        posterSrc="/images/esd-packaging-dispatch.jpg"
        motionScene="esd-packaging"
        description="An animated look at packing boards, drivers and sensors before they go to the rider."
        tags={["Packing", "Buzz Delivery", "Chennai"]}
      />
    </div>
  );
}

export default BuzzRadarHero;
