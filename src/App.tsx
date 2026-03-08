import { useEffect, useRef, useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, Volume2 } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Utility for tailwind class merging
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

declare global {
  interface Window {
    Hands: any;
    Camera: any;
    drawConnectors: any;
    drawLandmarks: any;
    HAND_CONNECTIONS: any;
  }
}

const TRACKS = [
  {
    id: 1,
    title: "SoundHelix Song 1",
    artist: "T. Schürger",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    cover: "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&q=80&w=300&h=300"
  },
  {
    id: 2,
    title: "SoundHelix Song 2",
    artist: "T. Schürger",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
    cover: "https://images.unsplash.com/photo-1511379938547-c1f69419868d?auto=format&fit=crop&q=80&w=300&h=300"
  },
  {
    id: 3,
    title: "SoundHelix Song 3",
    artist: "T. Schürger",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
    cover: "https://images.unsplash.com/photo-1493225457124-a1a2a5fd3a3b?auto=format&fit=crop&q=80&w=300&h=300"
  }
];

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTrackIdx, setCurrentTrackIdx] = useState(0);
  const [detectedGesture, setDetectedGesture] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [loadingCamera, setLoadingCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const lastGestureTimeRef = useRef(0);
  const lastWristXRef = useRef<number | null>(null);
  const cooldownMs = 1500;

  // Sync React state with actual audio element state
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleEnded = () => handleNext();

    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
    };
  }, []);

  const handlePlayPause = () => {
    if (audioRef.current) {
      if (audioRef.current.paused) {
        audioRef.current.play().catch(e => console.error("Audio play error:", e));
      } else {
        audioRef.current.pause();
      }
    }
  };

  const handleNext = () => {
    setCurrentTrackIdx((prev) => (prev + 1) % TRACKS.length);
  };

  const handlePrev = () => {
    setCurrentTrackIdx((prev) => (prev - 1 + TRACKS.length) % TRACKS.length);
  };

  // Handle track changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.load();
      if (isPlaying) {
        audioRef.current.play().catch(e => console.error("Audio play error:", e));
      }
    }
  }, [currentTrackIdx]);

  const isOpenPalm = (landmarks: any[]) => {
    // Check if fingertips (8, 12, 16, 20) are above the lower knuckles (6, 10, 14, 18)
    // Y=0 is the top of the screen, so "above" means a smaller Y value.
    const isIndexExtended = landmarks[8].y < landmarks[6].y;
    const isMiddleExtended = landmarks[12].y < landmarks[10].y;
    const isRingExtended = landmarks[16].y < landmarks[14].y;
    const isPinkyExtended = landmarks[20].y < landmarks[18].y;
    
    return isIndexExtended && isMiddleExtended && isRingExtended && isPinkyExtended;
  };

  const detectSwipe = (landmarks: any[]) => {
    const currentX = landmarks[0].x; // Wrist X coordinate (0.0 to 1.0)
    let direction = null;

    if (lastWristXRef.current !== null) {
      const deltaX = currentX - lastWristXRef.current;
      // Camera is mirrored. Moving hand to the right physically lowers the X value.
      if (deltaX < -0.06) direction = "RIGHT"; 
      if (deltaX > 0.06) direction = "LEFT";
    }
    lastWristXRef.current = currentX;
    return direction;
  };

  useEffect(() => {
    if (!cameraActive) return;

    const videoElement = videoRef.current;
    const canvasElement = canvasRef.current;
    if (!videoElement || !canvasElement) return;

    const canvasCtx = canvasElement.getContext('2d');
    if (!canvasCtx) return;

    if (!window.Hands || !window.Camera) {
      setCameraError("MediaPipe libraries not loaded yet. Please refresh the page.");
      setLoadingCamera(false);
      return;
    }

    let camera: any;
    let hands: any;

    const onResults = (results: any) => {
      canvasCtx.save();
      canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
      
      // Draw video frame on canvas (mirrored)
      canvasCtx.translate(canvasElement.width, 0);
      canvasCtx.scale(-1, 1);
      canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);

      if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];
        
        window.drawConnectors(canvasCtx, landmarks, window.HAND_CONNECTIONS, { color: '#10b981', lineWidth: 3 });
        window.drawLandmarks(canvasCtx, landmarks, { color: '#3b82f6', lineWidth: 2, radius: 3 });

        const currentTime = Date.now();
        if (currentTime - lastGestureTimeRef.current > cooldownMs) {
          if (isOpenPalm(landmarks)) {
            setDetectedGesture("Play / Pause");
            handlePlayPause();
            lastGestureTimeRef.current = currentTime;
            setTimeout(() => setDetectedGesture(null), 1000);
          } else {
            const swipe = detectSwipe(landmarks);
            if (swipe === "RIGHT") {
              setDetectedGesture("Next Track");
              handleNext();
              lastGestureTimeRef.current = currentTime;
              setTimeout(() => setDetectedGesture(null), 1000);
            } else if (swipe === "LEFT") {
              setDetectedGesture("Previous Track");
              handlePrev();
              lastGestureTimeRef.current = currentTime;
              setTimeout(() => setDetectedGesture(null), 1000);
            }
          }
        }
      } else {
        lastWristXRef.current = null;
      }
      canvasCtx.restore();
    };

    try {
      hands = new window.Hands({
        locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
      });

      hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.7,
        minTrackingConfidence: 0.7
      });

      hands.onResults(onResults);

      camera = new window.Camera(videoElement, {
        onFrame: async () => {
          if (videoElement.readyState >= 2) {
            await hands.send({ image: videoElement });
          }
        },
        width: 640,
        height: 480
      });

      camera.start().then(() => {
        setLoadingCamera(false);
        setCameraError(null);
      }).catch((err: any) => {
        console.error("Camera start error:", err);
        setCameraError("Could not start camera. Please ensure permissions are granted.");
        setLoadingCamera(false);
      });

    } catch (err) {
      console.error("MediaPipe initialization error:", err);
      setCameraError("Failed to initialize gesture recognition.");
      setLoadingCamera(false);
    }

    return () => {
      if (camera) {
        camera.stop();
      }
      if (hands) {
        hands.close();
      }
    };
  }, [cameraActive]);

  const currentTrack = TRACKS[currentTrackIdx];

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 font-sans flex flex-col items-center py-12 px-4 selection:bg-emerald-500/30">
      
      <div className="max-w-4xl w-full space-y-8">
        
        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-white">
            Touchless Media Player
          </h1>
          <p className="text-neutral-400 text-lg">
            Control your music with hand gestures
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          
          {/* Player Widget */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 md:p-8 shadow-2xl flex flex-col items-center space-y-8 relative overflow-hidden">
            {/* Background blur for album art */}
            <div 
              className="absolute inset-0 opacity-20 blur-3xl scale-150 pointer-events-none transition-all duration-1000"
              style={{ backgroundImage: `url(${currentTrack.cover})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
            />

            <div className="relative z-10 w-full max-w-xs aspect-square rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/10">
              <img 
                src={currentTrack.cover} 
                alt={currentTrack.title}
                className="w-full h-full object-cover transition-transform duration-700 hover:scale-105"
                referrerPolicy="no-referrer"
              />
            </div>

            <div className="relative z-10 text-center space-y-2 w-full">
              <h2 className="text-2xl font-bold text-white truncate">{currentTrack.title}</h2>
              <p className="text-neutral-400 font-medium">{currentTrack.artist}</p>
            </div>

            <div className="relative z-10 flex items-center justify-center gap-6 w-full">
              <button 
                onClick={handlePrev}
                className="p-3 text-neutral-400 hover:text-white transition-colors rounded-full hover:bg-white/5"
              >
                <SkipBack size={28} fill="currentColor" />
              </button>
              
              <button 
                onClick={handlePlayPause}
                className="w-16 h-16 flex items-center justify-center bg-white text-black rounded-full hover:scale-105 transition-transform shadow-lg"
              >
                {isPlaying ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-1" />}
              </button>
              
              <button 
                onClick={handleNext}
                className="p-3 text-neutral-400 hover:text-white transition-colors rounded-full hover:bg-white/5"
              >
                <SkipForward size={28} fill="currentColor" />
              </button>
            </div>

            <audio ref={audioRef} src={currentTrack.url} className="hidden" />
          </div>

          {/* Camera Widget */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 md:p-8 shadow-2xl flex flex-col space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-semibold text-white flex items-center gap-2">
                <span className="relative flex h-3 w-3">
                  {cameraActive && !loadingCamera && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  )}
                  <span className={cn("relative inline-flex rounded-full h-3 w-3", cameraActive && !loadingCamera ? "bg-emerald-500" : "bg-neutral-600")}></span>
                </span>
                Gesture Control
              </h3>
              
              {!cameraActive ? (
                <button 
                  onClick={() => { setCameraActive(true); setLoadingCamera(true); }}
                  className="px-4 py-2 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 rounded-full text-sm font-medium transition-colors"
                >
                  Enable Camera
                </button>
              ) : (
                <button 
                  onClick={() => setCameraActive(false)}
                  className="px-4 py-2 bg-red-500/10 text-red-400 hover:bg-red-500/20 rounded-full text-sm font-medium transition-colors"
                >
                  Disable
                </button>
              )}
            </div>

            <div className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden ring-1 ring-white/10">
              {cameraActive ? (
                <>
                  <video 
                    ref={videoRef} 
                    className="absolute inset-0 w-full h-full object-cover hidden" 
                    playsInline 
                    muted 
                  />
                  <canvas 
                    ref={canvasRef} 
                    className="absolute inset-0 w-full h-full object-cover"
                    width={640}
                    height={480}
                  />
                  
                  {loadingCamera && (
                    <div className="absolute inset-0 flex items-center justify-center bg-neutral-900/80 backdrop-blur-sm z-20">
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-8 h-8 border-4 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
                        <p className="text-sm text-neutral-400 font-medium">Starting camera...</p>
                      </div>
                    </div>
                  )}

                  {cameraError && (
                    <div className="absolute inset-0 flex items-center justify-center bg-neutral-900/90 p-6 text-center z-20">
                      <p className="text-red-400 text-sm">{cameraError}</p>
                    </div>
                  )}
                  
                  {/* Gesture Feedback Overlay */}
                  {detectedGesture && (
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/60 backdrop-blur-md text-white px-4 py-2 rounded-full text-sm font-bold tracking-wide border border-white/10 shadow-xl z-30 animate-in fade-in slide-in-from-top-4 duration-200">
                      {detectedGesture}
                    </div>
                  )}
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-neutral-500 gap-3">
                  <Volume2 size={32} className="opacity-50" />
                  <p className="text-sm font-medium">Camera is disabled</p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2">
              <div className="bg-neutral-800/50 rounded-xl p-3 text-center border border-neutral-700/50">
                <div className="text-2xl mb-1">🖐️</div>
                <div className="text-xs text-neutral-400 font-medium">Play/Pause</div>
              </div>
              <div className="bg-neutral-800/50 rounded-xl p-3 text-center border border-neutral-700/50">
                <div className="text-2xl mb-1">👈</div>
                <div className="text-xs text-neutral-400 font-medium">Previous</div>
              </div>
              <div className="bg-neutral-800/50 rounded-xl p-3 text-center border border-neutral-700/50">
                <div className="text-2xl mb-1">👉</div>
                <div className="text-xs text-neutral-400 font-medium">Next</div>
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
