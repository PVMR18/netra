import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  FileText,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { ExtractedDocumentData, UploadedDocument } from '../types/verification';
import { evaluateDocumentValidity, getDocLabel } from '../utils/verificationEngine';

interface DocumentSlotCardProps {
  document: UploadedDocument;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
  onUpdateExtracted: (id: string, updated: ExtractedDocumentData) => void;
}

export function DocumentSlotCard({
  document: doc,
  onRemove,
  onRetry,
  onUpdateExtracted,
}: DocumentSlotCardProps) {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftDob, setDraftDob] = useState('');
  const [draftNumber, setDraftNumber] = useState('');
  const [draftExpiry, setDraftExpiry] = useState('');
  const [draftNationality, setDraftNationality] = useState('');

  const ext = doc.extracted;
  const validity = doc.scanState === 'ready' && ext ? evaluateDocumentValidity(doc) : null;

  const openEditor = () => {
    if (!ext) return;
    setDraftName(ext.fullName);
    setDraftDob(ext.dateOfBirth);
    setDraftNumber(ext.documentNumber);
    setDraftExpiry(ext.expiryDate);
    setDraftNationality(ext.nationality || ext.issuingCountry);
    setEditing(true);
  };

  const saveEditor = () => {
    if (!ext) return;
    onUpdateExtracted(doc.id, {
      ...ext,
      fullName: draftName.trim(),
      dateOfBirth: draftDob.trim(),
      documentNumber: draftNumber.trim(),
      expiryDate: draftExpiry.trim(),
      nationality: draftNationality.trim(),
      manuallyEdited: true,
    });
    setEditing(false);
  };

  return (
    <article className="doc-card">
      <div className="doc-card-top">
        <div className="doc-thumb-wrap">
          {doc.previewUrl ? (
            <img src={doc.previewUrl} alt={getDocLabel(doc.type)} className="doc-thumb" />
          ) : (
            <div className="doc-thumb-pdf">
              <FileText size={24} />
              <span>PDF</span>
            </div>
          )}
        </div>

        <div className="doc-meta">
          <div className="doc-header-row">
            <div className="doc-title-group">
              <span className="doc-type-tag">{getDocLabel(doc.type)}</span>
              {doc.scanState === 'scanning' && (
                <span className="status-pill status-info">
                  <Loader2 size={13} className="spin" /> Reading fields...
                </span>
              )}
              {doc.scanState === 'error' && (
                <span className="status-pill status-fail">
                  <AlertCircle size={13} /> Scan Error
                </span>
              )}
              {validity && (
                <span className={`status-pill status-${validity.status}`}>
                  {validity.status === 'pass' && <CheckCircle2 size={13} />}
                  {validity.status === 'fail' && <ShieldAlert size={13} />}
                  {validity.label}
                </span>
              )}
            </div>

            <div className="doc-actions">
              {doc.scanState === 'ready' && ext && doc.type !== 'photograph' && (
                <button
                  type="button"
                  className="icon-btn"
                  title="Edit extracted fields"
                  aria-label={`Edit extracted fields for ${getDocLabel(doc.type)}`}
                  onClick={editing ? () => setEditing(false) : openEditor}
                >
                  <Edit3 size={16} />
                </button>
              )}
              {doc.scanState === 'error' && (
                <button
                  type="button"
                  className="icon-btn"
                  title="Retry document scan"
                  aria-label={`Retry scan for ${getDocLabel(doc.type)}`}
                  onClick={() => onRetry(doc.id)}
                >
                  <RefreshCw size={16} />
                </button>
              )}
              <button
                type="button"
                className="icon-btn icon-btn-danger"
                title="Remove document"
                aria-label={`Remove ${getDocLabel(doc.type)}`}
                onClick={() => onRemove(doc.id)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>

          <p className="doc-filename" title={doc.fileName}>
            {doc.fileName}
          </p>

          {doc.scanState === 'error' && (
            <p className="doc-error-text">{doc.errorMessage || 'Could not scan document.'}</p>
          )}

          {doc.scanState === 'ready' && ext && !editing && (
            <>
              {doc.type === 'photograph' ? (
                <p className="doc-photo-note">
                  {ext.hasPortrait
                    ? 'Portrait detected and ready for biometric comparison.'
                    : 'No clear human face was detected in this photo.'}
                </p>
              ) : (
                <dl className="doc-fields-grid">
                  <div>
                    <dt>Full Name</dt>
                    <dd>{ext.fullName || 'Not detected'}</dd>
                  </div>
                  <div>
                    <dt>Date of Birth</dt>
                    <dd className="mono">{ext.dateOfBirth || 'Not detected'}</dd>
                  </div>
                  <div>
                    <dt>Document No.</dt>
                    <dd className="mono">{ext.documentNumber || 'Not detected'}</dd>
                  </div>
                  <div>
                    <dt>Expiry Date</dt>
                    <dd className="mono">{ext.expiryDate || 'Not detected'}</dd>
                  </div>
                  {(ext.nationality || ext.issuingCountry) && (
                    <div>
                      <dt>Nationality / Issuer</dt>
                      <dd>{ext.nationality || ext.issuingCountry}</dd>
                    </div>
                  )}
                  {doc.mrzValidation?.present && (
                    <div>
                      <dt>MRZ Checksum</dt>
                      <dd className={doc.mrzValidation.allValid ? 'text-pass' : 'text-fail'}>
                        {doc.mrzValidation.allValid ? (
                          <span className="inline-icon-text">
                            <ShieldCheck size={14} /> Valid ({doc.mrzValidation.format})
                          </span>
                        ) : (
                          <span className="inline-icon-text">
                            <ShieldAlert size={14} /> Checksum Mismatch
                          </span>
                        )}
                      </dd>
                    </div>
                  )}
                </dl>
              )}

              {ext.tamperingIndicators.length > 0 && (
                <div className="inline-alert alert-fail compact-alert">
                  <ShieldAlert size={15} />
                  <span>{ext.tamperingIndicators[0]}</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {editing && ext && (
        <div className="doc-edit-form">
          <div className="edit-grid">
            <label>
              <span>Full Name</span>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="SURNAME GIVEN NAMES"
              />
            </label>
            <label>
              <span>Date of Birth (YYYY-MM-DD)</span>
              <input
                type="text"
                value={draftDob}
                onChange={(e) => setDraftDob(e.target.value)}
                placeholder="1990-05-14"
              />
            </label>
            <label>
              <span>Document Number</span>
              <input
                type="text"
                value={draftNumber}
                onChange={(e) => setDraftNumber(e.target.value)}
                placeholder="A1234567"
              />
            </label>
            <label>
              <span>Expiry Date (YYYY-MM-DD)</span>
              <input
                type="text"
                value={draftExpiry}
                onChange={(e) => setDraftExpiry(e.target.value)}
                placeholder="2030-05-14"
              />
            </label>
            <label>
              <span>Nationality</span>
              <input
                type="text"
                value={draftNationality}
                onChange={(e) => setDraftNationality(e.target.value)}
                placeholder="e.g. IND / USA"
              />
            </label>
          </div>
          <div className="edit-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={saveEditor}>
              Save Corrections
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
