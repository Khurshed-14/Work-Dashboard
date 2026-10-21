import { useState, useEffect, useRef } from "react";

interface SplashScreenProps {
  onFinish?: () => void;
}

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const [hasError, setHasError] = useState(false);
  const finishedRef = useRef(false);

  const triggerFinish = (delayMs = 0) => {
    if (finishedRef.current) return;
    finishedRef.current = true;

    setTimeout(() => {
      setFadingOut(true);
      setTimeout(() => {
        onFinish?.();
      }, 500);
    }, delayMs);
  };

  useEffect(() => {
    // 🛡️ Guarantees splash screen dismisses even if mobile fails to load the asset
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
        src="/nagad-logo.svg"
        alt="Nagad Logo"
        loading="eager"
        decoding="sync"
        // Explicit min-height & aspect-ratio prevents mobile WebKit 0x0 collapse
        className={`w-[85vw] max-w-[1500px] min-h-[300px] aspect-[4/2] object-contain transition-all duration-500 ease-out ${
          fadingOut ? "scale-150 opacity-0" : "scale-100 opacity-100"
        }`}
        onLoad={() => {
          triggerFinish(2700);
        }}
        onError={(e) => {
          console.error("Mobile failed to load SVG:", e);
          setHasError(true);
          triggerFinish(0);
        }}
      />
    </div>
  );
}