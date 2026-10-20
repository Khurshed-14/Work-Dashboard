import { useState, useRef } from "react";

interface SplashScreenProps {
  onFinish?: () => void;
}

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  function handleVideoEnded() {
    setFadingOut(true);
    setTimeout(() => {
      if (onFinish) onFinish();
    }, 500); // 500ms fade-out transition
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
        autoPlay
        muted
        playsInline
        onEnded={handleVideoEnded}
        onError={handleVideoError}
        className="max-w-full max-h-full object-contain scale-75 transition-transform duration-700 ease-out"
      />
    </div>
  );
}