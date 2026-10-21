import { useState, useEffect, useRef } from "react";

interface SplashScreenProps {
  onFinish?: () => void;
}

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const finishedRef = useRef(false);

  // Helper to trigger the fade-out and unmount once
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
    // 🛡️ Safety Net: If anything fails to fire, force dismiss after 4 seconds
    const fallbackTimer = setTimeout(() => {
      triggerFinish(0);
    }, 4000);

    return () => clearTimeout(fallbackTimer);
  }, []);

  return (
    <div
      className={`fixed inset-0 z-[9999] w-screen h-screen bg-[#FDFDFD] overflow-hidden select-none flex items-center justify-center transition-opacity duration-500 ease-out ${
        fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <img
        src="/nagad-logo.svg"
        alt="Nagad Logo"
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