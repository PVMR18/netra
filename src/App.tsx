import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Car,
  CheckCircle2,
  CreditCard,
  Home,
  Loader2,
  RotateCcw,
  Shield,
  ShieldCheck,
  Stamp,
  Upload,
  UserSquare2,
} from 'lucide-react';
import {
  DOCUMENT_TYPES,
  type BiometricVerificationResult,
  type DocumentType,
  type ExtractedDocumentData,
  type LiveCapture,
  type UploadedDocument,
  type VerificationReport,
} from './types/verification';
import { prepareDocumentFile } from './utils/imageUtils';
import { validateMrz } from './utils/mrzValidator';
import { buildVerificationReport } from './utils/verificationEngine';
import {
  analyzeDocumentImage,
  verifyLiveFaceAgainstDocuments,
} from './services/geminiVerifier';
import { DocumentSlotCard } from './components/DocumentSlotCard';
import { LiveCameraScanner } from './components/LiveCameraScanner';
import { VerificationReportView } from './components/VerificationReportView';
import Landing from './components/Landing';
import { saveInspection } from './api/inspectionApi';

type View = 'landing' | 'console';

function viewFromHash(): View {
  return window.location.hash === '#console' ? 'console' : 'landing';
}

function createSessionId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'CHK-';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function DocumentTypeIcon({ type }: { type: DocumentType }) {
  switch (type) {
    case 'passport':
      return <BookOpen size={20} />;
    case 'national_id':
      return <CreditCard size={20} />;
    case 'driving_license':
      return <Car size={20} />;
    case 'visa':
      return <Stamp size={20} />;
    case 'photograph':
      return <UserSquare2 size={20} />;
  }
}

function Console({ onHome }: { onHome: () => void }) {
  const [sessionId, setSessionId] = useState<string>(() => createSessionId());
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [liveCapture, setLiveCapture] = useState<LiveCapture | null>(null);
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [dragOverType, setDragOverType] = useState<DocumentType | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadTypeRef = useRef<DocumentType>('passport');
  const reportAnchorRef = useRef<HTMLDivElement | null>(null);

  const runDocumentScan = useCallback(
    async (docId: string, base64Data: string, mimeType: string, type: DocumentType) => {
      try {
        const extracted = await analyzeDocumentImage(base64Data, mimeType, type);
        const mrzValidation =
          extracted.mrzLines && extracted.mrzLines.length > 0
            ? validateMrz(extracted.mrzLines)
            : undefined;

        setDocuments((prev) =>
          prev.map((d) =>
            d.id === docId
              ? {
                  ...d,
                  scanState: 'ready',
                  errorMessage: undefined,
                  extracted,
                  mrzValidation,
                }
              : d
          )
        );
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Document scan failed. Please retry.';
        setDocuments((prev) =>
          prev.map((d) =>
            d.id === docId
              ? {
                  ...d,
                  scanState: 'error',
                  errorMessage: message,
                }
              : d
          )
        );
      }
    },
    []
  );

  const handleFileUpload = useCallback(
    async (file: File, type: DocumentType) => {
      setGlobalError(null);
      setReport(null);

      try {
        const prepared = await prepareDocumentFile(file);
        const newDocId = `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

        const newDoc: UploadedDocument = {
          id: newDocId,
          type,
          fileName: file.name,
          mimeType: prepared.mimeType,
          previewUrl: prepared.previewUrl,
          base64Data: prepared.base64Data,
          uploadedAt: Date.now(),
          scanState: 'scanning',
        };

        setDocuments((prev) => [...prev, newDoc]);
        void runDocumentScan(newDocId, prepared.base64Data, prepared.mimeType, type);
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : 'Failed to load document file.');
      }
    },
    [runDocumentScan]
  );

  const triggerUploadForType = (type: DocumentType) => {
    pendingUploadTypeRef.current = type;
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void handleFileUpload(file, pendingUploadTypeRef.current);
  };

  const handleRemoveDocument = (id: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    setReport(null);
  };

  const handleRetryScan = (id: string) => {
    const target = documents.find((d) => d.id === id);
    if (!target) return;
    setReport(null);
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, scanState: 'scanning', errorMessage: undefined } : d
      )
    );
    void runDocumentScan(target.id, target.base64Data, target.mimeType, target.type);
  };

  const handleUpdateExtracted = (id: string, updated: ExtractedDocumentData) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, extracted: updated } : d))
    );
    setReport(null);
  };

  const handleResetSession = () => {
    setSessionId(createSessionId());
    setDocuments([]);
    setLiveCapture(null);
    setReport(null);
    setGlobalError(null);
  };

  const readyDocs = documents.filter((d) => d.scanState === 'ready');
  const isAnyScanning = documents.some((d) => d.scanState === 'scanning');
  const canVerify = readyDocs.length > 0 && !isAnyScanning && !verifying;

  const handleRunVerification = async () => {
    if (!canVerify) return;
    setVerifying(true);
    setGlobalError(null);

    try {
      let biometricResult: BiometricVerificationResult | null = null;

      if (liveCapture) {
        const hasPortraitDocs = readyDocs.some(
          (d) => d.extracted?.hasPortrait || d.type === 'photograph'
        );
        if (hasPortraitDocs) {
          biometricResult = await verifyLiveFaceAgainstDocuments(liveCapture, readyDocs);
        }
      }

      const generated = buildVerificationReport({
        sessionId,
        documents: readyDocs,
        liveCapture,
        biometricResult,
      });

      setReport(generated);
      void saveInspection(generated, readyDocs);
      window.setTimeout(() => {
        reportAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : 'Verification failed. Please check your connection and try again.'
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="app-shell">
      {/* Minimal Header */}
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand brand-link" onClick={onHome} aria-label="Back to home page">
            <div className="brand-mark" aria-hidden="true">
              <Shield size={18} />
            </div>
            <div>
              <h1 className="brand-title">NETRA</h1>
              <p className="brand-subtitle">Border Checkpoint Verification</p>
            </div>
          </button>

          <div className="topbar-right no-print">
            <span className="session-badge mono" title="Current inspection session">
              {sessionId}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onHome}>
              <Home size={15} />
              Home
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleResetSession}
            >
              <RotateCcw size={15} />
              New Inspection
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {globalError && (
          <div className="inline-alert alert-fail" role="alert">
            <AlertCircle size={18} />
            <span>{globalError}</span>
          </div>
        )}

        {/* Step 1: Upload Documents */}
        <section className="step-card no-print" aria-labelledby="step-docs-heading">
          <div className="step-header">
            <span className="step-num">1</span>
            <div>
              <h2 id="step-docs-heading">Upload Identity Documents</h2>
              <p className="step-desc">
                Select or drop 2 or more documents to cross-check name, birthdate, document
                number, validity, and security details.
              </p>
            </div>
          </div>

          <div className="upload-grid">
            {DOCUMENT_TYPES.map((docType) => {
              const uploadedCount = documents.filter((d) => d.type === docType.id).length;
              const isDragTarget = dragOverType === docType.id;
              return (
                <button
                  key={docType.id}
                  type="button"
                  className={`upload-tile ${uploadedCount > 0 ? 'has-file' : ''} ${
                    isDragTarget ? 'drag-over' : ''
                  }`}
                  onClick={() => triggerUploadForType(docType.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverType(docType.id);
                  }}
                  onDragLeave={() => setDragOverType(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverType(null);
                    const droppedFile = e.dataTransfer.files?.[0];
                    if (droppedFile) {
                      void handleFileUpload(droppedFile, docType.id);
                    }
                  }}
                >
                  <div className="upload-tile-top">
                    <span className="upload-tile-icon">
                      <DocumentTypeIcon type={docType.id} />
                    </span>
                    {uploadedCount > 0 ? (
                      <span className="upload-count-badge">
                        <CheckCircle2 size={14} /> {uploadedCount}
                      </span>
                    ) : (
                      <Upload size={15} className="upload-hint-icon" />
                    )}
                  </div>
                  <span className="upload-tile-label">{docType.label}</span>
                  <span className="upload-tile-hint">{docType.hint}</span>
                </button>
              );
            })}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            onChange={handleFileInputChange}
          />

          {documents.length > 0 && (
            <div className="uploaded-list">
              {documents.map((doc) => (
                <DocumentSlotCard
                  key={doc.id}
                  document={doc}
                  onRemove={handleRemoveDocument}
                  onRetry={handleRetryScan}
                  onUpdateExtracted={handleUpdateExtracted}
                />
              ))}
            </div>
          )}
        </section>

        {/* Step 2: Live Camera Biometric Scan */}
        <section className="step-card no-print" aria-labelledby="step-camera-heading">
          <div className="step-header">
            <span className="step-num">2</span>
            <div>
              <h2 id="step-camera-heading">Live Camera Verification</h2>
              <p className="step-desc">
                Capture the traveler&apos;s face live to verify identity against uploaded
                document photos and check liveness.
              </p>
            </div>
          </div>

          <LiveCameraScanner
            capture={liveCapture}
            onCapture={(cap) => {
              setLiveCapture(cap);
              setReport(null);
            }}
            onClear={() => {
              setLiveCapture(null);
              setReport(null);
            }}
          />
        </section>

        {/* Step 3: Run Verification Action */}
        <div className="verify-bar no-print">
          <div className="verify-readiness">
            <span>
              <strong>{readyDocs.length}</strong> document{readyDocs.length === 1 ? '' : 's'}{' '}
              ready
            </span>
            <span className="dot-sep" aria-hidden="true">
              ·
            </span>
            <span>{liveCapture ? 'Live scan ready' : 'Live scan pending'}</span>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={!canVerify}
            onClick={() => void handleRunVerification()}
          >
            {verifying ? (
              <>
                <Loader2 size={19} className="spin" />
                Verifying Identity &amp; Documents...
              </>
            ) : isAnyScanning ? (
              <>
                <Loader2 size={19} className="spin" />
                Reading Uploaded Documents...
              </>
            ) : (
              <>
                <ShieldCheck size={19} />
                Verify Identity &amp; Cross-Check
              </>
            )}
          </button>
        </div>

        {/* Verification Report Output */}
        <div ref={reportAnchorRef}>
          {report && (
            <VerificationReportView
              report={report}
              documents={documents}
              liveCapture={liveCapture}
            />
          )}
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState<View>(viewFromHash);

  useEffect(() => {
    const onHashChange = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Always start a new page at the top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view]);

  const goTo = (next: View) => {
    window.location.hash = next === 'console' ? '#console' : '';
    setView(next);
  };

  return view === 'console' ? (
    <Console onHome={() => goTo('landing')} />
  ) : (
    <Landing onLaunch={() => goTo('console')} />
  );
}
