import { useState, useEffect, useRef } from "react";

interface SplashScreenProps {
  onFinish?: () => void;
}

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const finishedRef = useRef(false);
  const imgRef = useRef<HTMLImageElement>(null);

  const triggerFinish = (delayMs = 0) => {
    if (finishedRef.current) return;
    finishedRef.current = true;

    setTimeout(() => {
      setFadingOut(true);
      setTimeout(() => {
        onFinish?.();
      }, 500); // 500ms fade-out transition
    }, delayMs);
  };

  useEffect(() => {
    // 1. Mobile Cache Check: If the image is already cached/loaded, start the timer immediately
    if (imgRef.current?.complete && imgRef.current.naturalWidth !== 0) {
      triggerFinish(2700);
    }

    // 2. Fallback Safety Net: guarantees dismiss even if mobile network hangs
    const fallbackTimer = setTimeout(() => {
      triggerFinish(0);
    }, 4000);

    return () => clearTimeout(fallbackTimer);
  }, []);

  return (
    <div
      className={`fixed inset-0 z-[9999] w-full h-full min-h-dvh bg-[#fdfdfd] overflow-hidden select-none flex items-center justify-center transition-opacity duration-500 ease-out touch-none ${
        fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <img
        ref={imgRef}
        src="/nagad-logo.svg"
        alt="Nagad Logo"
        loading="eager"
        decoding="sync"
        className={`w-[85vw] max-w-[800px] h-auto object-contain transition-all duration-500 ease-out ${
          fadingOut ? "scale-150 opacity-0" : "scale-100 opacity-100"
        }`}
        onLoad={() => {
          triggerFinish(2700);
        }}
        onError={() => {
          triggerFinish(0);
        }}
      />
    </div>
  );
}