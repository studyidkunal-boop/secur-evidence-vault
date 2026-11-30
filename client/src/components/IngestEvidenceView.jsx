import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { LEGAL_LABEL, LEGAL_SHORT_LABEL } from '../config/legalConfig';
import {
  Upload,
  FileText,
  AlertCircle,
  CheckCircle2,
  Camera,
  MapPin,
  Navigation,
  RefreshCw,
  Video,
  Image as ImageIcon,
  ShieldCheck,
  Hash,
  ArrowRight,
  Copy,
  Check,
  RotateCcw,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

export default function IngestEvidenceView({
  onSuccess,
  onNavigateRegistry,
  initialData = null,
}) {
  const navigate = useNavigate();

  const [caseNumber, setCaseNumber] = useState(initialData?.case_number || '');
  const [title, setTitle] = useState(initialData?.title ? `${initialData.title} (Resubmitted)` : '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [category, setCategory] = useState(initialData?.category || 'Digital Device');
  const [serialNumber, setSerialNumber] = useState(initialData?.serial_number || '');
  const [seizureAddress, setSeizureAddress] = useState(initialData?.seizure_address || '');
  const [witnessName, setWitnessName] = useState(initialData?.witness_name || '');
  const [witnessContact, setWitnessContact] = useState(initialData?.witness_contact || '');
  const [files, setFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successInfo, setSuccessInfo] = useState(null);
  const [receiptCopied, setReceiptCopied] = useState(false);

  useEffect(() => {
    if (initialData) {
      if (initialData.case_number) setCaseNumber(initialData.case_number);
      if (initialData.title) setTitle(`${initialData.title} (v2 Resubmission)`);
      if (initialData.category) setCategory(initialData.category);
      if (initialData.seizure_address) setSeizureAddress(initialData.seizure_address);
      if (initialData.witness_name) setWitnessName(initialData.witness_name);
      if (initialData.witness_contact) setWitnessContact(initialData.witness_contact);
    }
  }, [initialData]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      files.forEach((item) => {
        if (item.preview) URL.revokeObjectURL(item.preview);
      });
    };
  }, []);

  // Live Location State
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [fetchingLocation, setFetchingLocation] = useState(false);
  const [locationError, setLocationError] = useState('');

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  // Validation: Ensure all statutory mandatory fields are non-empty and at least 1 file is selected
  const isFormValid =
    caseNumber.trim() !== '' &&
    category.trim() !== '' &&
    title.trim() !== '' &&
    description.trim() !== '' &&
    seizureAddress.trim() !== '' &&
    witnessName.trim() !== '' &&
    witnessContact.trim() !== '' &&
    files.length > 0;

  // Real-time client-side SHA-256 calculation for statutory audit transparency
  async function calculateFileSha256(file) {
    try {
      const buffer = await file.arrayBuffer();
      const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch {
      return '';
    }
  }

  // Appends captured/selected files to existing array state without replacing
  async function handleAppendFiles(newFiles) {
    if (!newFiles || newFiles.length === 0) return;
    const incoming = Array.from(newFiles);
    const enriched = await Promise.all(
      incoming.map(async (file) => {
        const sha256 = await calculateFileSha256(file);
        return {
          id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          file,
          name: file.name,
          size: file.size,
          type: file.type,
          sha256,
          preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
          isImage: file.type.startsWith('image/'),
          isVideo: file.type.startsWith('video/'),
        };
      })
    );

    setFiles((prev) => [...prev, ...enriched]);
    setErrorMessage('');
  }

  function handleRemoveFile(indexToRemove, e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setFiles((prev) => {
      const target = prev[indexToRemove];
      if (target?.preview) {
        URL.revokeObjectURL(target.preview);
      }
      return prev.filter((_, idx) => idx !== indexToRemove);
    });
  }

  function clearAllFiles(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    files.forEach((item) => {
      if (item.preview) URL.revokeObjectURL(item.preview);
    });
    setFiles([]);
  }

  function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }

  function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }

  function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleAppendFiles(e.dataTransfer.files);
    }
  }

  function handleFetchLocation() {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser or device.');
      return;
    }

    setFetchingLocation(true);
    setLocationError('');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude);
        setLongitude(position.coords.longitude);
        setAccuracy(position.coords.accuracy ? Math.round(position.coords.accuracy) : null);
        setFetchingLocation(false);
      },
      (err) => {
        console.warn('Geolocation capture error:', err.message);
        let errorMsg = 'Failed to fetch GPS location.';
        if (err.code === 1) {
          errorMsg = 'Location permission denied. Please allow GPS access in your browser settings.';
        } else if (err.code === 2) {
          errorMsg = 'GPS signal position unavailable. Please ensure GPS is active on your device.';
        } else if (err.code === 3) {
          errorMsg = 'GPS request timed out. Please try again.';
        }
        setLocationError(errorMsg);
        setFetchingLocation(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (files.length === 0) {
      setErrorMessage('Please capture or select forensic evidence (photo or video).');
      return;
    }

    setErrorMessage('');
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('case_number', caseNumber.trim());
      formData.append('title', (title.trim() || `${category || 'Digital'} Evidence Seizure`));
      formData.append('description', description.trim());
      formData.append('category', (category || 'Digital Device').trim());
      if (serialNumber.trim()) {
        formData.append('serial_number', serialNumber.trim());
      }
      formData.append('seizure_address', seizureAddress.trim());
      formData.append('witness_name', witnessName.trim());
      if (witnessContact.trim()) {
        formData.append('witness_contact', witnessContact.trim());
      }

      // Append all selected files to 'files' field in FormData
      files.forEach((item) => {
        formData.append('files', item.file);
      });
      // Backwards compatibility for single-file API endpoints
      if (files.length === 1) {
        formData.append('file', files[0].file);
      }

      if (latitude !== null && longitude !== null) {
        formData.append('latitude', latitude);
        formData.append('longitude', longitude);
      }

      const res = await api.post('/evidence/upload', formData);

      if (res.data.success) {
        const primary = res.data.evidence;
        const exhibits = res.data.attachments || primary?.attachments || [primary];
        const totalExhibits = res.data.totalExhibits || exhibits.length;

        setSuccessInfo({
          primary,
          exhibits,
          totalExhibits,
        });

        if (onSuccess) {
          onSuccess(primary, [primary]);
        }
      } else {
        throw new Error(res.data.error || 'Upload failed');
      }
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Failed to ingest evidence file.';
      setErrorMessage(msg);
    } finally {
      setUploading(false);
    }
  }

  function handleReset() {
    setCaseNumber('');
    setTitle('');
    setDescription('');
    setCategory('Digital Device');
    setSerialNumber('');
    setSeizureAddress('');
    setWitnessName('');
    setWitnessContact('');
    files.forEach((item) => {
      if (item.preview) URL.revokeObjectURL(item.preview);
    });
    setFiles([]);
    setSuccessInfo(null);
    setErrorMessage('');
  }

  return (
    <div className="w-full max-w-5xl mx-auto font-sans pb-16 px-1 sm:px-4">
      {/* Top Header with Generous Spacing */}
      <div className="pb-6 mb-7 border-b border-slate-200/90 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Police Seizure & Evidence Ingestion
              </h1>
              <p className="text-xs sm:text-[13px] text-slate-500 font-medium mt-0.5">
                Statutory Chain of Custody • {LEGAL_LABEL}
              </p>
            </div>
          </div>
        </div>

        <div className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full bg-blue-50 text-blue-800 text-xs font-mono font-semibold border border-blue-200">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <span>{LEGAL_SHORT_LABEL}</span>
        </div>
      </div>

      {/* Resubmission Mode Banner if applicable */}
      {initialData && !successInfo && (
        <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs space-y-1">
          <div className="flex items-center space-x-2 font-bold text-sm">
            <RotateCcw className="w-4 h-4 text-amber-700" />
            <span>Resubmission Protocol Active</span>
          </div>
          <p className="text-amber-800">
            You are registering a newly corrected version for Case <strong>#{initialData.case_number}</strong>. This creates a new immutable evidence row and audit log entry. The previous rejected exhibit remains permanently recorded in the ledger.
          </p>
        </div>
      )}

      {/* Hash Receipt Card on Successful Ingestion */}
      {successInfo ? (
        <div className="p-7 rounded-2xl bg-blue-50/70 border-2 border-blue-400 space-y-5 animate-in fade-in duration-200 shadow-md">
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div className="flex items-start space-x-3.5">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 mt-0.5 flex-shrink-0" />
              <div>
                <div className="flex items-center space-x-2">
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    Cryptographically Anchored
                  </span>
                  {successInfo.totalExhibits > 1 && (
                    <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-blue-200 text-blue-900">
                      {successInfo.totalExhibits} Exhibits Anchored
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-black text-slate-900 mt-1">
                  OFFICIAL HASH RECEIPT {successInfo.totalExhibits > 1 ? `(1 Complaint • ${successInfo.totalExhibits} Exhibits)` : ''}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Case #{successInfo.primary?.case_number} exhibits have been sealed into the immutable vault. Keep this receipt for court filing under {LEGAL_SHORT_LABEL}.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const exhibitsText = (successInfo.exhibits || [successInfo.primary])
                  .map(
                    (ex, idx) =>
                      `EXHIBIT #${idx + 1}:\nTITLE: ${ex.title || successInfo.primary?.title}\nFILE: ${ex.file_name}\nEVIDENCE ID: ${successInfo.primary?.id}\nSHA-256: ${ex.sha256_hash}`
                  )
                  .join('\n-------------------------------------------\n');

                const receiptText = `=== SECURA EVIDENCE VAULT HASH RECEIPT ===\nCASE NO: ${successInfo.primary?.case_number}\nTOTAL EXHIBITS: ${successInfo.totalExhibits}\nINGESTED AT: ${successInfo.primary?.created_at || new Date().toISOString()}\nLEGAL REF: ${LEGAL_LABEL}\n===========================================\n${exhibitsText}\n===========================================`;
                navigator.clipboard.writeText(receiptText);
                setReceiptCopied(true);
                setTimeout(() => setReceiptCopied(false), 3000);
              }}
              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-white border border-blue-300 text-blue-700 hover:bg-blue-100 font-bold text-xs shadow-xs transition cursor-pointer"
            >
              {receiptCopied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700">Receipts Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Hash Receipt{successInfo.totalExhibits > 1 ? 's' : ''}</span>
                </>
              )}
            </button>
          </div>

          {/* Exhibits Hash Cards List */}
          <div className="space-y-3">
            {(successInfo.exhibits || [successInfo.primary]).map((item, idx) => (
              <div
                key={item.id || item.sha256_hash || idx}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-white rounded-xl border border-blue-200 text-xs shadow-2xs"
              >
                <div className="flex items-start space-x-2.5">
                  <span className="w-6 h-6 rounded-lg bg-blue-600 text-white font-mono font-bold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase font-mono">
                      Exhibit #{idx + 1} • {item.file_name}
                    </span>
                    <p className="font-bold text-slate-900 truncate">{item.title || successInfo.primary?.title}</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {item.file_size ? `${(item.file_size / 1024).toFixed(1)} KB` : ''} • {successInfo.primary?.category || 'Digital'}
                    </p>
                  </div>
                </div>

                <div className="sm:text-right">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase font-mono">Complaint ID</span>
                  <p className="font-mono text-slate-800 font-bold break-all select-all">{successInfo.primary?.id}</p>
                </div>

                <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase font-mono flex items-center space-x-1">
                      <Hash className="w-3.5 h-3.5 text-blue-600" />
                      <span>Individual Exhibit SHA-256 Hash</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(item.sha256_hash)}
                      className="text-[10px] text-blue-600 hover:text-blue-800 font-mono font-semibold flex items-center space-x-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy hash</span>
                    </button>
                  </div>
                  <p className="font-mono text-blue-900 font-bold break-all select-all text-xs sm:text-sm bg-blue-50/60 p-2.5 rounded-lg border border-blue-100 mt-1">
                    {item.sha256_hash}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                if (onNavigateRegistry) onNavigateRegistry();
                else navigate('/inspector/evidence');
              }}
              className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition flex items-center space-x-2 shadow-xs cursor-pointer"
            >
              <span>Go to My Evidence</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="px-5 py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs border border-slate-300 transition cursor-pointer"
            >
              + Ingest Another Exhibit
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-7">
          {/* Error Message Box */}
          {errorMessage && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center space-x-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Section 1: Case & Category */}
          <div className="p-6 sm:p-7 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <span className="w-6 h-6 rounded-full bg-black text-white text-xs font-bold flex items-center justify-center">
                  1
                </span>
                <h2 className="text-xs sm:text-[13px] font-bold text-slate-900 uppercase tracking-wider">
                  Case & Category
                </h2>
              </div>
              <span className="text-[10px] font-mono font-bold text-slate-400">MANDATORY</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Case Number / FIR ID <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={caseNumber}
                  onChange={(e) => setCaseNumber(e.target.value)}
                  placeholder="e.g. CR-2026-9402"
                  className="w-full px-4 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-1 focus:ring-black transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Evidence Category <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-1 focus:ring-black cursor-pointer transition"
                >
                  <option value="Digital Device">Digital Device</option>
                  <option value="Weapon">Weapon</option>
                  <option value="Narcotics">Narcotics</option>
                  <option value="Documents">Documents</option>
                  <option value="Physical Contraband">Physical Contraband</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Evidence Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Confiscated Mobile Phone with Extortion SMS / 9mm Beretta Pistol"
                className="w-full px-4 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-1 focus:ring-black transition"
              />
            </div>
          </div>

          {/* Section 2: Seizure Specifications */}
          <div className="p-6 sm:p-7 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <span className="w-6 h-6 rounded-full bg-black text-white text-xs font-bold flex items-center justify-center">
                  2
                </span>
                <h2 className="text-xs sm:text-[13px] font-bold text-slate-900 uppercase tracking-wider">
                  Seizure Specifications
                </h2>
              </div>
              <span className="text-[10px] font-mono font-bold text-slate-400">MANDATORY</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Item Serial Number / IMEI <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder="e.g. 864920194829104"
                  className="w-full px-4 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-1 focus:ring-black transition"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">Optional hardware identifier</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Seizure Context & Condition <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Document physical recovery state, tamper seal ID, packaging integrity, power state..."
                  className="w-full px-4 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-1 focus:ring-black transition"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Chain of Custody & Protocol */}
          <div className="p-6 sm:p-7 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <span className="w-6 h-6 rounded-full bg-black text-white text-xs font-bold flex items-center justify-center">
                  3
                </span>
                <h2 className="text-xs sm:text-[13px] font-bold text-slate-900 uppercase tracking-wider">
                  Chain of Custody & Protocol
                </h2>
              </div>
              <span className="text-[10px] font-mono font-bold text-slate-400">MANDATORY</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Physical Seizure Location / Landmark <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={seizureAddress}
                onChange={(e) => setSeizureAddress(e.target.value)}
                placeholder="e.g. Flat 402, Shanti Heights, Near AIIMS Metro Gate 3, South Delhi"
                className="w-full px-4 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-1 focus:ring-black transition"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Independent Witness Name <span className="text-rose-500">*</span>
                </label>
                <span className="text-[11px] text-slate-500 block mb-1.5">
                  Statutory requirement under Bharatiya Sakshya Adhiniyam / Evidence Act.
                </span>
                <input
                  type="text"
                  required
                  value={witnessName}
                  onChange={(e) => setWitnessName(e.target.value)}
                  placeholder="e.g. Ramesh Chandra (Local Resident)"
                  className="w-full px-4 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-1 focus:ring-black transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Witness Contact Number <span className="text-rose-500">*</span>
                </label>
                <span className="text-[11px] text-slate-500 block mb-1.5">
                  Direct phone number for judicial summons verification.
                </span>
                <input
                  type="text"
                  required
                  value={witnessContact}
                  onChange={(e) => setWitnessContact(e.target.value)}
                  placeholder="e.g. +91 98765 43210"
                  className="w-full px-4 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-1 focus:ring-black transition"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Cryptographic Anchoring & Field Media */}
          <div className="p-6 sm:p-7 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <span className="w-6 h-6 rounded-full bg-black text-white text-xs font-bold flex items-center justify-center">
                  4
                </span>
                <h2 className="text-xs sm:text-[13px] font-bold text-slate-900 uppercase tracking-wider">
                  Cryptographic Anchoring & Media Capture
                </h2>
              </div>
              <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                SEC. 65B
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
              {/* Media Selection / Camera */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-slate-800">
                    Field Evidence Capture (Photos / Videos / Files) <span className="text-rose-500">*</span>
                  </label>
                  {files.length > 0 && (
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full">
                      {files.length} {files.length === 1 ? 'file' : 'files'} attached
                    </span>
                  )}
                </div>

                {/* Hidden input for Camera capture */}
                <input
                  type="file"
                  ref={cameraInputRef}
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    handleAppendFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {/* Hidden input for Multi-file picker */}
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*,video/*,application/pdf,text/*"
                  multiple
                  onChange={(e) => {
                    handleAppendFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {files.length === 0 ? (
                  /* Empty state dropzone */
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`border-2 border-dashed rounded-2xl p-7 text-center transition ${
                      isDragging
                        ? 'border-blue-500 bg-blue-50/40'
                        : 'border-slate-200 hover:border-slate-400 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex flex-col items-center py-2">
                      <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 mb-3 shadow-2xs">
                        <Camera className="w-6 h-6" />
                      </div>
                      <p className="text-xs sm:text-sm font-semibold text-slate-800">
                        Capture Photos or Browse Multiple Files
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1 max-w-sm">
                        Sequential camera capture and batch file selection with instant client-side SHA-256 calculation
                      </p>
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => cameraInputRef.current?.click()}
                          className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-black hover:bg-slate-800 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-blue-400" />
                          <span>Capture Photo</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-blue-600" />
                          <span>Add More Files</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Multi-file preview grid & controls */
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className="border border-slate-200 rounded-2xl p-3 bg-slate-50/60 space-y-3"
                  >
                    {/* Header bar with Action Buttons & Clear */}
                    <div className="flex items-center justify-between px-1 flex-wrap gap-2">
                      <div className="flex items-center space-x-1.5">
                        <ImageIcon className="w-4 h-4 text-emerald-600" />
                        <span className="text-xs font-bold text-slate-800">
                          Attached Exhibits ({files.length})
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          (
                          {(
                            files.reduce((acc, curr) => acc + curr.size, 0) /
                            (1024 * 1024)
                          ).toFixed(2)}{' '}
                          MB)
                        </span>
                      </div>

                      <div className="flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={() => cameraInputRef.current?.click()}
                          className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-black hover:bg-slate-800 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-blue-400" />
                          <span>Capture Another Photo</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold transition cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add More Files</span>
                        </button>

                        <button
                          type="button"
                          onClick={clearAllFiles}
                          className="text-xs text-rose-500 hover:text-rose-700 hover:underline cursor-pointer font-medium px-1"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    {/* Attached Exhibits Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto p-1">
                      {files.map((item, index) => (
                        <div
                          key={item.id}
                          className="relative rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden flex flex-col justify-between"
                        >
                          {/* Image or File Preview Box */}
                          <div className="relative h-28 bg-slate-100 flex items-center justify-center overflow-hidden">
                            {item.isImage && item.preview ? (
                              <img
                                src={item.preview}
                                alt={item.name}
                                className="w-full h-full object-cover"
                              />
                            ) : item.isVideo ? (
                              <div className="flex flex-col items-center justify-center text-slate-600">
                                <Video className="w-7 h-7 text-blue-600 mb-1" />
                                <span className="text-[10px] font-mono font-bold">VIDEO</span>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center justify-center text-slate-600">
                                <FileText className="w-7 h-7 text-slate-500 mb-1" />
                                <span className="text-[10px] font-mono uppercase font-bold">
                                  {item.name.split('.').pop()}
                                </span>
                              </div>
                            )}

                            {/* Index Badge */}
                            <span className="absolute top-1.5 left-1.5 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-black/70 text-white backdrop-blur-xs">
                              #{index + 1}
                            </span>

                            {/* Remove (X) Button */}
                            <button
                              type="button"
                              onClick={(e) => handleRemoveFile(index, e)}
                              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-xs transition cursor-pointer"
                              title="Remove this exhibit"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Metadata & Individual SHA-256 Card Footer */}
                          <div className="p-2 bg-white border-t border-slate-100 space-y-1">
                            <div className="flex items-center justify-between">
                              <p className="text-[11px] font-bold text-slate-800 truncate max-w-[130px]" title={item.name}>
                                {item.name}
                              </p>
                              <span className="text-[10px] font-mono text-slate-400">
                                {(item.size / 1024).toFixed(1)} KB
                              </span>
                            </div>

                            {/* Individual SHA-256 Hash Display with Copy Button */}
                            <div className="bg-slate-50 rounded-lg p-1.5 border border-slate-100 flex items-center justify-between">
                              <div className="min-w-0 pr-1">
                                <span className="text-[8px] font-mono text-slate-400 block font-bold">SHA-256:</span>
                                <span className="text-[9px] font-mono text-blue-700 truncate block select-all font-semibold">
                                  {item.sha256 ? `${item.sha256.slice(0, 16)}...` : 'Computing...'}
                                </span>
                              </div>
                              {item.sha256 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigator.clipboard.writeText(item.sha256);
                                  }}
                                  className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                                  title="Copy full SHA-256 hash"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Bottom Quick Action Strip */}
                    <div className="flex items-center justify-center space-x-2 pt-1">
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="flex-1 py-2 px-3 border border-dashed border-slate-300 hover:border-black rounded-xl bg-white hover:bg-slate-50 text-center cursor-pointer transition flex items-center justify-center space-x-1.5 text-xs font-semibold text-slate-700"
                      >
                        <Camera className="w-3.5 h-3.5 text-slate-800" />
                        <span>Capture Another Photo</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex-1 py-2 px-3 border border-dashed border-blue-200 hover:border-blue-400 rounded-xl bg-white hover:bg-blue-50/50 text-center cursor-pointer transition flex items-center justify-center space-x-1.5 text-xs font-semibold text-blue-700"
                      >
                        <Plus className="w-3.5 h-3.5 text-blue-600" />
                        <span>Add More Files</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Live GPS Geotag */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-2">
                  Live GPS Seizure Geotag
                </label>

                <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <MapPin className="w-4 h-4 text-slate-500" />
                      <span className="text-xs font-semibold text-slate-800">
                        {latitude !== null ? 'Coordinates Anchored' : 'GPS Unacquired'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleFetchLocation}
                      disabled={fetchingLocation}
                      className="px-3.5 py-1.5 rounded-lg bg-black hover:bg-slate-800 text-white text-xs font-semibold flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50 shadow-2xs"
                    >
                      <Navigation className={`w-3.5 h-3.5 ${fetchingLocation ? 'animate-spin' : ''}`} />
                      <span>{fetchingLocation ? 'Acquiring...' : 'Acquire GPS'}</span>
                    </button>
                  </div>

                  {latitude !== null ? (
                    <div className="p-3 bg-white rounded-xl border border-slate-200 font-mono text-[11px] text-slate-700 space-y-1">
                      <div>LAT: {latitude.toFixed(6)}°</div>
                      <div>LON: {longitude.toFixed(6)}°</div>
                      {accuracy && <div className="text-[10px] text-slate-400">Accuracy: ±{accuracy}m</div>}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Acquire satellite coordinates to bind physical seizure landmark into cryptographic hash.
                    </p>
                  )}

                  {locationError && (
                    <p className="text-[11px] text-amber-700 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                      {locationError}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Ingest Action Button */}
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="submit"
              disabled={!isFormValid || uploading}
              className="px-10 py-4 rounded-xl bg-black hover:bg-slate-800 text-white font-bold text-sm transition shadow-md flex items-center space-x-2.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {uploading
                  ? `Sealing ${files.length} Exhibit${files.length > 1 ? 's' : ''}...`
                  : files.length > 1
                  ? `Seal & Ingest ${files.length} Exhibits`
                  : 'Seal & Ingest Evidence'}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
