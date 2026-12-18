import {
  AlertTriangle,
  CheckCircle2,
  Printer,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type {
  CheckStatus,
  LiveCapture,
  UploadedDocument,
  VerificationReport,
} from '../types/verification';
import { getDocLabel } from '../utils/verificationEngine';

interface VerificationReportViewProps {
  report: VerificationReport;
  documents: UploadedDocument[];
  liveCapture: LiveCapture | null;
}

function StatusIcon({ status }: { status: CheckStatus }) {
  if (status === 'pass') return <CheckCircle2 size={18} className="text-pass" />;
  if (status === 'fail') return <XCircle size={18} className="text-fail" />;
  if (status === 'warn') return <AlertTriangle size={18} className="text-warn" />;
  return <ShieldCheck size={18} className="text-muted" />;
}

export function VerificationReportView({
  report,
  documents,
  liveCapture,
}: VerificationReportViewProps) {
  const readyDocs = documents.filter((d) => d.scanState === 'ready');

  return (
    <section className="report-section" aria-label="Checkpoint Verification Report">
      {/* Primary Verdict Banner */}
      <div className={`verdict-banner verdict-${report.verdict.toLowerCase()}`}>
        <div className="verdict-main">
          <div className="verdict-icon">
            {report.verdict === 'CLEARED' && <ShieldCheck size={32} />}
            {report.verdict === 'REVIEW' && <AlertTriangle size={32} />}
            {report.verdict === 'FLAGGED' && <ShieldAlert size={32} />}
          </div>
          <div>
            <p className="verdict-kicker">
              CHECKPOINT DECISION · SESSION {report.sessionId}
            </p>
            <h2 className="verdict-title">{report.verdictHeadline}</h2>
            <ul className="verdict-reasons">
              {report.verdictReasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-secondary no-print"
          onClick={() => window.print()}
        >
          <Printer size={16} />
          Print Log
        </button>
      </div>

      {/* Biometric Face Comparison Panel */}
      <div className="report-card">
        <div className="report-card-header">
          <div className="report-card-title">
            <UserCheck size={19} />
            <h3>Live Biometric Face Verification</h3>
          </div>
          <span className={`status-pill status-${report.biometricStatus}`}>
            {report.biometricStatus === 'pass'
              ? 'MATCH'
              : report.biometricStatus === 'fail'
                ? 'FAILED'
                : 'REVIEW'}
          </span>
        </div>

        <p className="report-summary">{report.biometricHeadline}</p>

        <div className="biometric-strip">
          {liveCapture && (
            <div className="bio-photo-box">
              <img src={liveCapture.primaryDataUrl} alt="Live camera scan" />
              <span>Live Camera Scan</span>
            </div>
          )}
          {readyDocs
            .filter((d) => d.previewUrl && (d.extracted?.hasPortrait || d.type === 'photograph'))
            .map((doc) => {
              const match = report.biometricResult?.perDocumentMatches.find(
                (m) => m.documentId === doc.id
              );
              return (
                <div key={doc.id} className="bio-photo-box">
                  <img src={doc.previewUrl} alt={getDocLabel(doc.type)} />
                  <span>
                    {getDocLabel(doc.type)}
                    {match ? ` · ${match.confidence}%` : ''}
                  </span>
                </div>
              );
            })}
        </div>

        {report.biometricResult && (
          <div className="bio-details">
            <div className="bio-metric-row">
              <strong>Liveness &amp; Anti-Spoof:</strong>{' '}
              <span className={`text-${report.biometricResult.livenessStatus}`}>
                {report.biometricResult.livenessStatus.toUpperCase()}
              </span>{' '}
              — {report.biometricResult.livenessSummary}
            </div>
            {report.biometricResult.spoofIndicators.length > 0 && (
              <div className="inline-alert alert-fail compact-alert">
                <ShieldAlert size={15} />
                <span>Spoof alerts: {report.biometricResult.spoofIndicators.join('; ')}</span>
              </div>
            )}
            {report.biometricResult.perDocumentMatches.length > 0 && (
              <ul className="check-detail-list">
                {report.biometricResult.perDocumentMatches.map((m) => (
                  <li key={m.documentId}>
                    <strong>{getDocLabel(m.documentType)}:</strong>{' '}
                    {m.matched ? 'Matched' : 'Mismatch'} ({m.confidence}%) — {m.summary}
                  </li>
                ))}
              </ul>
            )}
            {report.biometricResult.crossDocumentPhotoSummary && (
              <p className="bio-cross-note">
                <strong>Cross-document portrait consistency:</strong>{' '}
                {report.biometricResult.crossDocumentPhotoSummary}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Cross-Document Identity Checks (Name, DOB, Doc Numbers) */}
      <div className="report-grid">
        {[report.nameCheck, report.dobCheck, report.documentNumberCheck].map((item) => (
          <div key={item.id} className="report-card">
            <div className="report-card-header">
              <div className="report-card-title">
                <StatusIcon status={item.status} />
                <h3>{item.title}</h3>
              </div>
            </div>
            <p className="report-summary">{item.summary}</p>
            <ul className="check-detail-list">
              {item.details.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* Document Validity & Expiry Table */}
      <div className="report-card">
        <div className="report-card-header">
          <div className="report-card-title">
            <ShieldCheck size={19} />
            <h3>Document Validity &amp; Expiry</h3>
          </div>
        </div>
        <div className="table-scroll">
          <table className="validity-table">
            <thead>
              <tr>
                <th>Document</th>
                <th>Document No.</th>
                <th>Issue Date</th>
                <th>Expiry Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {report.validityChecks.map((row) => (
                <tr key={row.documentId}>
                  <td>{getDocLabel(row.documentType)}</td>
                  <td className="mono">{row.documentNumber}</td>
                  <td className="mono">{row.issueDate}</td>
                  <td className="mono">{row.expiryDate}</td>
                  <td>
                    <span className={`status-pill status-${row.status}`}>{row.label}</span>
                    <div className="table-subtext">{row.detail}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Security Details & MRZ Inspection */}
      <div className="report-card">
        <div className="report-card-header">
          <div className="report-card-title">
            <ShieldCheck size={19} />
            <h3>Security Details &amp; MRZ Checksums</h3>
          </div>
        </div>
        <div className="security-list">
          {report.securityChecks.map((sec) => (
            <div key={sec.id} className="security-item">
              <div className="security-item-head">
                <StatusIcon status={sec.status} />
                <strong>{sec.title}</strong>
                <span className={`status-pill status-${sec.status}`}>
                  {sec.status === 'pass'
                    ? 'PASS'
                    : sec.status === 'fail'
                      ? 'FLAGGED'
                      : 'REVIEW'}
                </span>
              </div>
              <ul className="check-detail-list">
                {sec.details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <p className="report-timestamp">
        Generated at {report.generatedAt} · Automated checkpoint aid — final clearance requires
        border officer confirmation.
      </p>
    </section>
  );
}
