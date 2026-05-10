'use client';

import { useState, useRef, useEffect } from 'react';
import styles from './deepscan.module.css';

interface BackendResponse {
  filename: string;
  prediction: 'real' | 'fake';
  confidence: string;
}

interface PredictionResult {
  filename: string;
  class: 'real' | 'fake';
  confidence: number;
}

export default function DeepscanPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>('');
  const [filename, setFilename] = useState<string>('');
  const [isScanning, setIsScanning] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const uploadZoneRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const STEPS = ['Reading image data', 'Applying normalization transforms', 'Running CNN forward pass', 'Computing softmax probabilities', 'Generating classification result'];
  const DELAYS = [100, 650, 1250, 1900, 2550];

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    uploadZoneRef.current?.classList.add(styles.dragover);
  };

  const handleDragLeave = () => {
    uploadZoneRef.current?.classList.remove(styles.dragover);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    uploadZoneRef.current?.classList.remove(styles.dragover);
    const f = e.dataTransfer.files[0];
    if (f?.type.startsWith('image/')) {
      loadFile(f);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) loadFile(f);
  };

  const loadFile = (f: File) => {
    setFile(f);
    setFilename(f.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      setPreview(e.target?.result as string);
      reset();
    };
    reader.readAsDataURL(f);
  };

  const reset = () => {
    setResult(null);
    setError('');
    setShowSteps(false);
    setActiveStep(-1);
    setCompletedSteps([]);
    setIsScanning(false);
  };

  const handleRemove = () => {
    setFile(null);
    setPreview('');
    setFilename('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    reset();
  };

  const animateSteps = () => {
    setShowSteps(true);
    STEPS.forEach((_, i) => {
      const timeout = setTimeout(() => {
        if (i > 0) {
          setCompletedSteps((prev) => [...prev, i - 1]);
        }
        setActiveStep(i);
      }, DELAYS[i]);

      return () => clearTimeout(timeout);
    });
  };

  const handleAnalyze = async () => {
    if (!file) return;

    setLoading(true);
    setIsScanning(true);
    setError('');
    setResult(null);
    animateSteps();

    const formData = new FormData();
    formData.append('file', file);

    try {
      const [res] = await Promise.all([
        fetch('/api/predict', { method: 'POST', body: formData }),
        new Promise((r) => setTimeout(r, 3200)),
      ]);

      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const backendData = (await res.json()) as BackendResponse;
      
      // Parse backend response: convert confidence string "95.23%" to number 0.9523
      const confidenceValue = parseFloat(backendData.confidence) / 100;
      
      const data: PredictionResult = {
        filename: backendData.filename,
        class: backendData.prediction as 'real' | 'fake',
        confidence: confidenceValue,
      };

      setCompletedSteps((prev) => [...prev, 4]);
      setIsScanning(false);
      await new Promise((r) => setTimeout(r, 300));
      setResult(data);
    } catch (err) {
      setIsScanning(false);
      setError(
        err instanceof Error && (err.message.includes('fetch') || err.message.includes('Failed'))
          ? 'Cannot connect to server. Ensure FastAPI is running on localhost:8000.'
          : err instanceof Error
            ? err.message
            : 'An error occurred'
      );
      reset();
    } finally {
      setLoading(false);
    }
  };

  const isReal = result?.class === 'real';
  const confidence = result?.confidence ?? 0;

  return (
    <div className={styles.page}>
      {/* Topbar */}
      <nav className={styles.topbar}>
        <a href="#" className={styles.logo}>
          <div className={styles.logoMark}>
            <svg viewBox="0 0 16 16">
              <path d="M8 2a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm-4 4a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm8 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm-4 4a1 1 0 1 1 0 2 1 1 0 0 1 0-2z" />
            </svg>
          </div>
          <span className={styles.logoName}>DeepScan</span>
        </a>
      </nav>

      {/* Main */}
      <main className={styles.main}>
        <div className={styles.headingBlock}>
          <div className={styles.headingLabel}>Image Analysis</div>
          <h1>Deepfake Detection</h1>
          <p className={styles.sub}>Upload an image and the model will classify it as real or AI-generated with a confidence score.</p>
        </div>

        {/* Upload Zone */}
        {!preview && (
          <div
            ref={uploadZoneRef}
            className={styles.uploadZone}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileSelect} style={{ display: 'none' }} />
            <div className={styles.uploadIcon}>
              <svg viewBox="0 0 24 24">
                <polyline points="16 16 12 12 8 16" />
                <line x1="12" y1="12" x2="12" y2="21" />
                <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
              </svg>
            </div>
            <div className={styles.uploadTitle}>Drop image here</div>
            <div className={styles.uploadSub}>
              <b>Browse files</b> &nbsp;·&nbsp; JPG PNG WEBP
            </div>
          </div>
        )}

        {/* Preview panel */}
        {preview && (
          <div className={styles.previewPanel}>
            <div className={styles.panelHeader}>
              <div className={styles.panelFilename}>
                <div className={styles.fileIcon}>
                  <svg viewBox="0 0 24 24">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                </div>
                <span>{filename}</span>
              </div>
              <button className={styles.btnRemove} onClick={handleRemove}>
                Remove
              </button>
            </div>

            <div className={`${styles.previewImgArea} ${isScanning ? styles.scanning : ''}`}>
              <img src={preview} alt="Preview" className={styles.previewImg} />
              {isScanning && (
                <>
                  <div className={styles.scanLine} />
                  <div className={styles.corners}>
                    <span></span>
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </>
              )}
            </div>

            {showSteps && (
              <div className={styles.stepsArea}>
                {STEPS.map((step, i) => (
                  <div
                    key={i}
                    className={`${styles.step} ${activeStep === i ? styles.active : ''} ${completedSteps.includes(i) ? styles.done : ''}`}
                  >
                    <div className={styles.stepIndicator}>
                      <div className={styles.stepDotInner} />
                    </div>
                    {step}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Analyze button */}
        <button className={`${styles.btnAnalyze} ${loading ? styles.loading : ''}`} onClick={handleAnalyze} disabled={!file || loading}>
          <div className={styles.btnSpinner} />
          <span className={styles.btnText}>{loading ? 'Analyzing...' : file ? 'Analyze Image' : 'Upload Image First'}</span>
          {!loading && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>}
        </button>

        {/* Error */}
        {error && (
          <div className={styles.errorBox}>
            <svg viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        {/* Result */}
        {result && (
          <div className={styles.resultArea}>
            <div className={`${styles.resultCard} ${isReal ? styles.real : styles.fake}`}>
              <div className={styles.resultTop}>
                <div className={styles.verdictIcon}>
                  <svg viewBox="0 0 24 24">
                    {isReal ? (
                      <>
                        <polyline points="20 6 9 17 4 12" />
                      </>
                    ) : (
                      <>
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </>
                    )}
                  </svg>
                </div>
                <div>
                  <div className={styles.verdictLabel}>{isReal ? 'Authentic' : 'Deepfake'}</div>
                  <div className={styles.verdictTitle}>{isReal ? 'Real Image' : 'AI-Generated'}</div>
                  <div className={styles.verdictClass}>class: {result.class}</div>
                </div>
              </div>
              <div className={styles.confArea}>
                <div className={styles.confRow}>
                  <span className={styles.confLabel}>Confidence</span>
                  <span className={styles.confPct}>{(confidence * 100).toFixed(1)}%</span>
                </div>
                <div className={styles.barTrack}>
                  <div className={styles.barFill} style={{ width: `${confidence * 100}%` }} />
                </div>
              </div>
              <div className={styles.metaRow}>
                <div className={styles.metaCell}>
                  <div className={styles.metaCellLabel}>File</div>
                  <div className={styles.metaCellVal}>{filename}</div>
                </div>
                <div className={styles.metaCell}>
                  <div className={styles.metaCellLabel}>Model</div>
                  <div className={styles.metaCellVal}>CNN · PyTorch</div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
