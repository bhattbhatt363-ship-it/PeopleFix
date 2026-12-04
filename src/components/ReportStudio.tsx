import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Video,
  UploadCloud,
  Trash2,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ShieldCheck,
  MapPin,
  StopCircle,
  RefreshCw,
  FileWarning,
  ArrowRight,
} from 'lucide-react';
import { apiFetch, uploadMediaWithProgress } from '../lib/api';
import { InteractiveCommunityMap } from './GoogleMapsView';
import type {
  AiAnalysisData,
  AuthUser,
  Category,
  Report,
  UploadLimits,
  UploadedMedia,
} from '../types';

interface PendingUploadItem {
  localId: string;
  file: File;
  previewUrl: string;
  mediaType: 'image' | 'video';
  durationSeconds?: number;
  progress: number;
  status: 'uploading' | 'uploaded' | 'error';
  error?: string;
  uploaded?: UploadedMedia;
}

interface ReportStudioProps {
  user: AuthUser | null;
  categories: Category[];
  onRequireAuth: () => void;
  onReportSubmitted: (report: Report) => void;
}

export function ReportStudio({
  user,
  categories,
  onReportSubmitted,
}: ReportStudioProps) {
  const [captureMode, setCaptureMode] = useState<'photo' | 'video' | 'upload'>('upload');
  const [limits, setLimits] = useState<UploadLimits>({
    maxImageMb: 10,
    maxVideoMb: 50,
    maxVideoSeconds: 60,
    videoSampleFps: 1,
  });

  // Camera & Recording state
  const [cameraConsent, setCameraConsent] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // Uploaded media queue
  const [mediaItems, setMediaItems] = useState<PendingUploadItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // AI Analysis state
  const [userNote, setUserNote] = useState('');
  const [aiStatus, setAiStatus] = useState<
    'idle' | 'Uploading' | 'Processing' | 'Analyzing' | 'Analysis Complete' | 'Analysis Failed'
  >('idle');
  const [aiJobId, setAiJobId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiAnalysisData | null>(null);

  // Smart Report editable form
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'roads');
  const [description, setDescription] = useState('');
  const [visibleCondition, setVisibleCondition] = useState('');
  const [severity, setSeverity] = useState<'Low' | 'Moderate' | 'Serious' | 'Critical'>('Moderate');
  const [potentialRisks, setPotentialRisks] = useState('');
  const [suggestedSolution, setSuggestedSolution] = useState('');
  const [suggestedOrgType, setSuggestedOrgType] = useState('');

  // Location & Privacy
  const [location, setLocation] = useState<{ lat: number; lng: number }>({ lat: 12.9716, lng: 77.5946 });
  const [publicLocationLabel, setPublicLocationLabel] = useState('');
  const [city, setCity] = useState(user?.city || 'Bengaluru');
  const [country, setCountry] = useState(user?.country || 'India');
  const [hideExactLocation, setHideExactLocation] = useState(true);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [userApproved, setUserApproved] = useState(false);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<UploadLimits>('/api/config/upload-limits')
      .then(setLimits)
      .catch(() => {});
    return () => {
      stopCameraStream();
    };
  }, []);

  const stopCameraStream = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setIsRecording(false);
  };

  const startCamera = async (withAudio: boolean) => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported in this browser. Use Upload from Device instead.');
      return;
    }
    try {
      stopCameraStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: withAudio,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
          void videoPreviewRef.current.play();
        }
      }, 60);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera permission unavailable: ${err.message}. You can upload photos or videos from your device.`
          : 'Unable to access camera.'
      );
    }
  };

  const validateAndUploadFile = async (file: File, durationSeconds?: number) => {
    const mime = file.type.toLowerCase();
    const isImage = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime);
    const isVideo = ['video/mp4', 'video/quicktime', 'video/webm'].includes(mime);

    if (!isImage && !isVideo) {
      setSubmitError(`Unsupported file "${file.name}". Please use JPG, PNG, WEBP, MP4, MOV, or WEBM.`);
      return;
    }

    const maxBytes = (isVideo ? limits.maxVideoMb : limits.maxImageMb) * 1024 * 1024;
    if (file.size > maxBytes) {
      setSubmitError(
        `"${file.name}" exceeds the ${isVideo ? limits.maxVideoMb : limits.maxImageMb} MB limit.`
      );
      return;
    }

    if (isVideo && durationSeconds && durationSeconds > limits.maxVideoSeconds) {
      setSubmitError(`Video exceeds the maximum ${limits.maxVideoSeconds}s duration limit.`);
      return;
    }

    const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const previewUrl = URL.createObjectURL(file);

    const newItem: PendingUploadItem = {
      localId,
      file,
      previewUrl,
      mediaType: isVideo ? 'video' : 'image',
      durationSeconds,
      progress: 0,
      status: 'uploading',
    };

    setMediaItems((prev) => [...prev, newItem]);
    await performUpload(localId, file, durationSeconds);
  };

  const performUpload = async (localId: string, file: File, durationSeconds?: number) => {
    setMediaItems((prev) =>
      prev.map((m) => (m.localId === localId ? { ...m, status: 'uploading', error: undefined, progress: 0 } : m))
    );
    try {
      const uploaded = await uploadMediaWithProgress(file, {
        stage: 'original',
        durationSeconds,
        onProgress: (pct) => {
          setMediaItems((prev) =>
            prev.map((m) => (m.localId === localId ? { ...m, progress: pct } : m))
          );
        },
      });
      setMediaItems((prev) =>
        prev.map((m) => (m.localId === localId ? { ...m, status: 'uploaded', progress: 100, uploaded } : m))
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload interrupted.';
      setMediaItems((prev) =>
        prev.map((m) => (m.localId === localId ? { ...m, status: 'error', error: msg } : m))
      );
    }
  };

  const capturePhotoSnapshot = () => {
    if (!videoPreviewRef.current) return;
    const video = videoPreviewRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `camera-photo-${Date.now()}.jpg`, { type: 'image/jpeg' });
        void validateAndUploadFile(file);
      },
      'image/jpeg',
      0.9
    );
  };

  const startVideoRecording = () => {
    if (!streamRef.current) return;
    recordedChunksRef.current = [];
    setRecordSeconds(0);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm'
      : 'video/mp4';
    const recorder = new MediaRecorder(streamRef.current, { mimeType });
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
    };

    recorder.onstop = () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      const blob = new Blob(recordedChunksRef.current, { type: mimeType });
      const ext = mimeType.includes('webm') ? 'webm' : 'mp4';
      const file = new File([blob], `recorded-evidence-${Date.now()}.${ext}`, { type: mimeType });
      void validateAndUploadFile(file, recordSeconds);
      setIsRecording(false);
    };

    recorder.start(500);
    setIsRecording(true);
    timerRef.current = window.setInterval(() => {
      setRecordSeconds((prev) => {
        if (prev + 1 >= limits.maxVideoSeconds) {
          recorder.stop();
          return limits.maxVideoSeconds;
        }
        return prev + 1;
      });
    }, 1000);
  };

  const stopVideoRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleFileSelection = async (files: FileList | null) => {
    if (!files) return;
    setSubmitError(null);
    for (const file of Array.from(files)) {
      if (file.type.startsWith('video/')) {
        // Measure video duration locally before upload
        const duration = await new Promise<number>((resolve) => {
          const v = document.createElement('video');
          v.preload = 'metadata';
          v.onloadedmetadata = () => {
            URL.revokeObjectURL(v.src);
            resolve(Number.isFinite(v.duration) ? v.duration : 0);
          };
          v.onerror = () => resolve(0);
          v.src = URL.createObjectURL(file);
        });
        await validateAndUploadFile(file, duration);
      } else {
        await validateAndUploadFile(file);
      }
    }
  };

  const removeMediaItem = (localId: string) => {
    setMediaItems((prev) => {
      const target = prev.find((m) => m.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((m) => m.localId !== localId);
    });
  };

  const uploadedMediaIds = mediaItems
    .filter((m) => m.status === 'uploaded' && m.uploaded)
    .map((m) => m.uploaded!.id);

  const runGeminiAnalysis = async () => {
    if (uploadedMediaIds.length === 0) {
      setAiError('Please upload or capture at least one photo or video first.');
      return;
    }
    setAiError(null);
    setAiStatus('Uploading');

    try {
      const res = await apiFetch<{
        jobId: string;
        status: 'Uploading' | 'Processing' | 'Analyzing' | 'Analysis Complete' | 'Analysis Failed';
        type: 'image' | 'video';
        analysis?: AiAnalysisData;
        error?: string;
      }>('/api/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({ mediaIds: uploadedMediaIds, userNote }),
      });

      setAiJobId(res.jobId);
      setAiStatus(res.status);

      if (res.status === 'Analysis Complete' && res.analysis) {
        applyAiResultToForm(res.analysis);
        return;
      }

      // Poll async video job status
      for (let i = 0; i < 45; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const job = await apiFetch<{
          status: 'Uploading' | 'Processing' | 'Analyzing' | 'Analysis Complete' | 'Analysis Failed';
          analysis?: AiAnalysisData;
          error?: string;
        }>(`/api/ai/jobs/${res.jobId}`);
        setAiStatus(job.status);
        if (job.status === 'Analysis Complete' && job.analysis) {
          applyAiResultToForm(job.analysis);
          return;
        }
        if (job.status === 'Analysis Failed') {
          setAiError(job.error || 'Video analysis failed. Please try photo upload or manual entry.');
          return;
        }
      }
      setAiStatus('Analysis Failed');
      setAiError('Video analysis timed out. You can still complete the report manually or upload still photos.');
    } catch (err) {
      setAiStatus('Analysis Failed');
      setAiError(err instanceof Error ? err.message : 'AI analysis failed.');
    }
  };

  const applyAiResultToForm = (data: AiAnalysisData) => {
    setAiResult(data);
    setTitle(data.problemTitle);
    setCategoryId(data.categoryId);
    setDescription(data.summaryDescription);
    setVisibleCondition(data.visibleCondition);
    setSeverity(data.severity);
    setPotentialRisks(data.potentialRisks);
    setSuggestedSolution(data.suggestedSolution);
    setSuggestedOrgType(data.suggestedOrgType);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!userApproved) {
      setSubmitError('Please review the report details and check the approval confirmation box.');
      return;
    }
    if (title.trim().length < 5) {
      setSubmitError('Please provide a clear problem title (at least 5 characters).');
      return;
    }
    if (description.trim().length < 10) {
      setSubmitError('Please provide a problem description (at least 10 characters).');
      return;
    }
    if (!publicLocationLabel.trim()) {
      setSubmitError('Please enter or select a neighbourhood / public location label.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ report: Report }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          title,
          categoryId,
          description,
          visibleCondition,
          severity,
          potentialRisks,
          suggestedSolution,
          suggestedOrgType,
          latitude: location.lat,
          longitude: location.lng,
          publicLocationLabel,
          city,
          country,
          hideExactLocation,
          isAnonymous,
          mediaIds: uploadedMediaIds,
          aiJobId,
          userApproved,
        }),
      });
      stopCameraStream();
      onReportSubmitted(res.report);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Evidence-First Civic Reporting
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mt-1 text-balance">
            Capture a Problem. Make a Difference.
          </h1>
          <p className="text-slate-600 dark:text-slate-400 mt-2 max-w-2xl">
            Take a photograph, record a short video, or upload media from your device. Gemini AI analyzes visible evidence to draft a structured report that you review and approve.
          </p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
          Max image: {limits.maxImageMb} MB · Max video: {limits.maxVideoMb} MB / {limits.maxVideoSeconds}s
        </div>
      </div>

      {/* Emergency notice */}
      <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <strong>Not for life-threatening emergencies:</strong> If you are witnessing an active fire, medical crisis, downed high-voltage wire, or structural collapse, immediately call local emergency services (112 in India).
        </div>
      </div>

      {/* Step 1: Capture / Upload Evidence */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            01. Capture or Upload Visual Evidence
          </h2>
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setCaptureMode('photo');
                stopCameraStream();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                captureMode === 'photo'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" /> Take a Photo
            </button>
            <button
              type="button"
              onClick={() => {
                setCaptureMode('video');
                stopCameraStream();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                captureMode === 'video'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Video className="w-3.5 h-3.5" /> Record a Video
            </button>
            <button
              type="button"
              onClick={() => {
                setCaptureMode('upload');
                stopCameraStream();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                captureMode === 'upload'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <UploadCloud className="w-3.5 h-3.5" /> Upload from Device
            </button>
          </div>
        </div>

        {/* Mode A & B: Camera Photo or Video Recording */}
        {(captureMode === 'photo' || captureMode === 'video') && (
          <div className="space-y-4">
            {!cameraConsent ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6 text-center space-y-3">
                <Camera className="w-8 h-8 text-emerald-600 mx-auto" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {captureMode === 'photo' ? 'Camera Permission Required' : 'Camera & Microphone Permission Required'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  CommunityFix AI only accesses your {captureMode === 'photo' ? 'camera' : 'camera and microphone'} while you actively capture evidence. You can review, retake, or delete media before submitting.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCameraConsent(true);
                    void startCamera(captureMode === 'video');
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Allow Access & Open Camera
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {!cameraActive && !cameraError && (
                  <button
                    type="button"
                    onClick={() => void startCamera(captureMode === 'video')}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    Start {captureMode === 'photo' ? 'Photo Camera' : 'Video Camera'}
                  </button>
                )}

                {cameraError && (
                  <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
                    <span>{cameraError}</span>
                    <button
                      type="button"
                      onClick={() => setCaptureMode('upload')}
                      className="underline font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Switch to Upload
                    </button>
                  </div>
                )}

                {cameraActive && (
                  <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
                    <video
                      ref={videoPreviewRef}
                      muted
                      playsInline
                      className="w-full max-h-[380px] object-cover"
                    />
                    {isRecording && (
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-red-600 text-white text-xs font-mono tabular-nums">
                        REC {String(Math.floor(recordSeconds / 60)).padStart(2, '0')}:
                        {String(recordSeconds % 60).padStart(2, '0')} / 00:{String(limits.maxVideoSeconds).padStart(2, '0')}
                      </div>
                    )}
                    <div className="p-3 bg-slate-900/95 flex flex-wrap items-center justify-between gap-3">
                      {captureMode === 'photo' ? (
                        <button
                          type="button"
                          onClick={capturePhotoSnapshot}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          <Camera className="w-4 h-4" /> Capture Photo
                        </button>
                      ) : isRecording ? (
                        <button
                          type="button"
                          onClick={stopVideoRecording}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                        >
                          <StopCircle className="w-4 h-4" /> Stop Recording
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={startVideoRecording}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
                        >
                          <Video className="w-4 h-4" /> Start Recording
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={stopCameraStream}
                        className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                      >
                        Close Camera
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Mode C: Upload from Device */}
        {captureMode === 'upload' && (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void handleFileSelection(e.dataTransfer.files);
            }}
            className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-8 text-center space-y-3"
          >
            <UploadCloud className="w-10 h-10 text-sky-600 dark:text-sky-400 mx-auto" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Select or drag photos and videos from your device
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Supports JPG, JPEG, PNG, WEBP (up to {limits.maxImageMb} MB) and MP4, MOV, WEBM (up to {limits.maxVideoMb} MB / {limits.maxVideoSeconds}s)
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/jpg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
              className="hidden"
              onChange={(e) => void handleFileSelection(e.target.files)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
            >
              Browse Gallery / Files
            </button>
          </div>
        )}

        {/* Uploaded Media Preview Grid */}
        {mediaItems.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Attached Evidence ({mediaItems.length})
              </span>
              <span className="text-xs text-slate-500">
                Remove or retake any item before submitting
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {mediaItems.map((item) => (
                <div
                  key={item.localId}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden"
                >
                  <div className="aspect-video bg-slate-900 relative">
                    {item.mediaType === 'image' ? (
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <video
                        src={item.previewUrl}
                        controls
                        className="w-full h-full object-cover"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => removeMediaItem(item.localId)}
                      title="Remove file"
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/80 text-white hover:bg-red-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {item.file.name}
                      </span>
                      <span className="text-slate-500 tabular-nums shrink-0">
                        {(item.file.size / (1024 * 1024)).toFixed(1)} MB
                      </span>
                    </div>
                    {item.status === 'uploading' && (
                      <div className="space-y-1">
                        <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 transition-all"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 tabular-nums">Uploading {item.progress}%</p>
                      </div>
                    )}
                    {item.status === 'uploaded' && (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Ready for AI analysis
                      </p>
                    )}
                    {item.status === 'error' && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] text-red-600 dark:text-red-400">{item.error}</p>
                        <button
                          type="button"
                          onClick={() => void performUpload(item.localId, item.file, item.durationSeconds)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> Retry Upload
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Gemini AI Trigger */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Optional context note for Gemini AI (e.g., landmark or duration of issue)
            </label>
            <input
              type="text"
              value={userNote}
              onChange={(e) => setUserNote(e.target.value)}
              placeholder="e.g. Water pipe leaking near east bus shelter since yesterday morning"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <button
            type="button"
            disabled={uploadedMediaIds.length === 0 || ['Uploading', 'Processing', 'Analyzing'].includes(aiStatus)}
            onClick={() => void runGeminiAnalysis()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-gradient-to-r from-emerald-600 to-sky-600 text-white hover:from-emerald-700 hover:to-sky-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {['Uploading', 'Processing', 'Analyzing'].includes(aiStatus) ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> {aiStatus}...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" /> Analyze Evidence with Gemini AI
              </>
            )}
          </button>
        </div>

        {/* Real AI Processing Status / Result / Failure Fallback */}
        {aiStatus !== 'idle' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                AI Analysis Pipeline State: {aiStatus}
              </span>
              <span className="text-xs text-slate-500">
                Preliminary AI Observation · Pending Human Verification
              </span>
            </div>

            {aiStatus === 'Analysis Failed' && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 space-y-2">
                <div className="flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                  <FileWarning className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{aiError || 'AI analysis could not be completed.'}</span>
                </div>
                <div className="flex flex-wrap gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setCaptureMode('photo')}
                    className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-400 underline cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" /> Switch to Photo Capture
                  </button>
                  <button
                    type="button"
                    onClick={() => void runGeminiAnalysis()}
                    className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 underline cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry Analysis
                  </button>
                  <span className="text-slate-600 dark:text-slate-400">
                    Or fill out the structured report below manually.
                  </span>
                </div>
              </div>
            )}

            {aiStatus === 'Analysis Complete' && aiResult && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <p className="font-semibold text-slate-800 dark:text-slate-200">Visible Damage Observed</p>
                  <p className="text-slate-600 dark:text-slate-400">{aiResult.visibleDamage}</p>
                </div>
                <div className="space-y-1.5">
                  <p className="font-semibold text-slate-800 dark:text-slate-200">Evidence-Supported Causes</p>
                  <p className="text-slate-600 dark:text-slate-400">{aiResult.suggestedCauses}</p>
                </div>
                {aiResult.videoTimelineSummary && (
                  <div className="md:col-span-2 space-y-1">
                    <p className="font-semibold text-slate-800 dark:text-slate-200">Video Frame Summary</p>
                    <p className="text-slate-600 dark:text-slate-400">{aiResult.videoTimelineSummary}</p>
                  </div>
                )}
                <div className="md:col-span-2 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-2">
                  {aiResult.evidenceLimitationsNote}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Step 2: Location Selection */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            02. Problem Location & Privacy
          </h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            Selected: {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
          </span>
        </div>

        <InteractiveCommunityMap
          allowPick
          selectedLocation={location}
          heightClass="h-[340px]"
          defaultCenter={location}
          defaultZoom={12}
          onPickLocation={(loc) => {
            setLocation({ lat: loc.lat, lng: loc.lng });
            if (loc.label && !publicLocationLabel) {
              setPublicLocationLabel(loc.label);
            }
            if (loc.city) {
              setCity(loc.city);
            }
          }}
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Public Area / Landmark Label *
            </label>
            <input
              type="text"
              required
              value={publicLocationLabel}
              onChange={(e) => setPublicLocationLabel(e.target.value)}
              placeholder="e.g. Near 100ft Rd Signal, Indiranagar"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              City / Town / Village *
            </label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Bengaluru"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Country
            </label>
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="India"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={hideExactLocation}
              onChange={(e) => setHideExactLocation(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            />
            <MapPin className="w-3.5 h-3.5 text-emerald-600" />
            Protect exact residential coordinates (round public pin to ~110m area grid)
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            />
            <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
            Publish anonymously (hide my name from public feed)
          </label>
        </div>
      </section>

      {/* Step 3: Smart Report Generator & User Approval */}
      <form
        onSubmit={(e) => void handleSubmitReport(e)}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            03. Review & Approve Structured Report
          </h2>
          <span className="text-xs text-slate-500">
            Reporter: {isAnonymous ? 'Anonymous Citizen' : user?.fullName || 'Guest Reporter'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Problem Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Large pothole with crumbling asphalt near bus stop"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category *
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Estimated Severity *
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as 'Low' | 'Moderate' | 'Serious' | 'Critical')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="Low">Low</option>
                <option value="Moderate">Moderate</option>
                <option value="Serious">Serious</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Detailed Problem Description *
          </label>
          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what is happening and how it affects pedestrians, commuters, or residents..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Visible Condition
            </label>
            <textarea
              rows={2}
              value={visibleCondition}
              onChange={(e) => setVisibleCondition(e.target.value)}
              placeholder="Visible wear, obstruction, or surface state..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Potential Safety Risks
            </label>
            <textarea
              rows={2}
              value={potentialRisks}
              onChange={(e) => setPotentialRisks(e.target.value)}
              placeholder="Possible hazards for pedestrians, cyclists, vehicles, or public health..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Suggested Action / Solution
            </label>
            <textarea
              rows={2}
              value={suggestedSolution}
              onChange={(e) => setSuggestedSolution(e.target.value)}
              placeholder="Recommended civic repair or community coordination step..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Suggested Responsible Organization / Authority
            </label>
            <input
              type="text"
              value={suggestedOrgType}
              onChange={(e) => setSuggestedOrgType(e.target.value)}
              placeholder="e.g. Municipal Road Maintenance Division"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
          <label className="flex items-start gap-3 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={userApproved}
              onChange={(e) => setUserApproved(e.target.checked)}
              className="mt-1 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            />
            <span>
              <strong>Final Reporter Approval:</strong> I confirm that the uploaded media and edited details accurately represent a real community issue, contain no private personal phone numbers or harassment, and understand that AI analysis does not replace official human verification.
            </span>
          </label>
        </div>

        {submitError && (
          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
            {submitError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-slate-500">
            A unique Report ID will be assigned upon submission for transparent status tracking.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Publishing Report...
              </>
            ) : (
              <>
                Submit Approved Report <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
