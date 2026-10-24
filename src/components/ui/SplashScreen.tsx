import { useState, useRef, useEffect } from "react";

interface SplashScreenProps {
  onFinish?: () => void;
}

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    // Imperatively try playing
    const playPromise = video.play();

    if (playPromise !== undefined) {
      playPromise.catch((err) => {
        // Autoplay blocked by Low Power Mode or browser policy
        console.warn("Autoplay blocked (e.g., Low Power Mode):", err);
        // Dismiss splash screen immediately without showing a paused frame / play button
        if (onFinish) onFinish();
      });
    }

    // Safety fallback: if video stalls or hangs for more than 4 seconds, dismiss
    const fallbackTimeout = setTimeout(() => {
      if (onFinish) onFinish();
    }, 4000);

    return () => clearTimeout(fallbackTimeout);
  }, [onFinish]);

  function handleVideoEnded() {
    setFadingOut(true);
    setTimeout(() => {
      if (onFinish) onFinish();
    }, 500);
  }

  function handleVideoError() {
    if (onFinish) onFinish();
  }

  return (
    <div
      className={`fixed inset-0 z-[9999] w-screen h-screen bg-white overflow-hidden select-none transition-opacity duration-500 ease-out flex items-center justify-center ${
        fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <video
        ref={videoRef}
        src="/nagad.mp4"
        muted
        playsInline
        preload="auto"
        onEnded={handleVideoEnded}
        onError={handleVideoError}
        className="max-w-full max-h-full object-contain scale-75 transition-transform duration-700 ease-out pointer-events-none animate-in fade-in duration-700"
      />
    </div>
  );
}