import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import jsQR from 'jsqr';
import { toDataURL } from 'qrcode';
import {
  decodeSyncChunks,
  encodePodToTeacherChunks,
  encodeTeacherToPodChunks,
  mergeSyncState,
  type SyncDirection,
} from '../../engines/qrSyncEngine';
import type { SomaLoopStore } from '../../storage/db';
import {
  POD_IDS,
  isValidPodId,
  type ChildProfile,
  type SkillProgress,
} from '../../types/domain';

export interface QrSyncPanelProps {
  childrenList: ChildProfile[];
  progress: SkillProgress[];
  activePodId: string;
  store: SomaLoopStore;
  onSyncMerged: (merged: {
    children: ChildProfile[];
    progress: SkillProgress[];
    mergedCount: number;
  }) => void;
}

function parseTokenLines(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) {
        return parsed;
      }
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        Array.isArray((parsed as { chunks?: unknown }).chunks)
      ) {
        const chunks = (parsed as { chunks: unknown[] }).chunks;
        if (chunks.every((item) => typeof item === 'string')) {
          return chunks;
        }
      }
    } catch {
      // Fall through to line/token splitting so decodeSyncChunks reports clean error
    }
  }

  return trimmed
    .split(/\s+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

async function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read file'));
    reader.readAsText(file);
  });
}

async function persistMergedState(
  store: SomaLoopStore,
  merged: { children: ChildProfile[]; progress: SkillProgress[] },
): Promise<void> {
  await Promise.all(merged.children.map((child) => store.saveChild(child)));
  await store.bulkPutSkillProgress(merged.progress);
}

/**
 * Bidirectional zero-Wi-Fi QR Sync panel:
 * - Exports compact `pod_to_teacher` (`p2t`) and `teacher_to_pod` (`t2p`) QR frames + JSON download
 * - Imports via live camera QR scan (`jsqr`), pasted chunk tokens, or `.json` file upload
 * - Never mutates state on corrupt/incomplete tokens
 */
export function QrSyncPanel({
  childrenList,
  progress,
  activePodId,
  store,
  onSyncMerged,
}: QrSyncPanelProps) {
  const [selectedPodId, setSelectedPodId] = useState<string>(() =>
    isValidPodId(activePodId) ? activePodId : 'POD-1',
  );
  const [direction, setDirection] = useState<SyncDirection>('p2t');
  const [chunkIndex, setChunkIndex] = useState(0);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  const [pasteText, setPasteText] = useState('');
  const [importBanner, setImportBanner] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [scannedChunks, setScannedChunks] = useState<string[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);
  const cameraStartingRef = useRef(false);
  const cameraSessionIdRef = useRef(0);
  const childrenRef = useRef(childrenList);
  const progressRef = useRef(progress);

  childrenRef.current = childrenList;
  progressRef.current = progress;

  useEffect(() => {
    if (isValidPodId(activePodId)) {
      setSelectedPodId(activePodId);
      setChunkIndex(0);
    }
  }, [activePodId]);

  const podChildren = useMemo(
    () => childrenList.filter((c) => c.podId === selectedPodId),
    [childrenList, selectedPodId],
  );

  const podProgress = useMemo(() => {
    const childIds = new Set(podChildren.map((c) => c.id));
    return progress.filter((p) => childIds.has(p.childId));
  }, [podChildren, progress]);

  const chunks = useMemo(() => {
    if (direction === 'p2t') {
      return encodePodToTeacherChunks({
        podId: selectedPodId,
        children: podChildren,
        progress: podProgress,
      });
    }
    const verified = podProgress.filter(
      (p) => p.teacherDecision !== undefined || p.teacherVerifiedAt !== undefined,
    );
    return encodeTeacherToPodChunks({
      podId: selectedPodId,
      children: podChildren,
      teacherDecisions: verified.length > 0 ? verified : podProgress,
    });
  }, [direction, selectedPodId, podChildren, podProgress]);

  const safeChunkIndex = Math.min(chunkIndex, Math.max(0, chunks.length - 1));
  const activeChunk = chunks[safeChunkIndex] ?? '';

  useEffect(() => {
    let cancelled = false;
    setQrDataUrl(null);
    if (!activeChunk) return;

    toDataURL(activeChunk, { width: 240, margin: 2, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeChunk]);

  const stopCamera = () => {
    cameraSessionIdRef.current += 1;
    cameraStartingRef.current = false;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (!unmountedRef.current) {
      setScannedChunks([]);
      setCameraOpen(false);
    }
  };

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      stopCamera();
    };
  }, []);

  const applyDecodedChunks = (tokens: string[]): boolean => {
    const decoded = decodeSyncChunks(tokens);
    if (!decoded.ok) {
      setImportBanner({ kind: 'error', text: decoded.error });
      return false;
    }

    const merged = mergeSyncState(
      { children: childrenRef.current, progress: progressRef.current },
      { children: decoded.children, progress: decoded.progress },
    );

    onSyncMerged(merged);
    setImportBanner({
      kind: 'success',
      text: `Synced ${merged.mergedCount} updates from ${decoded.podId} (${decoded.direction}).`,
    });

    void persistMergedState(store, merged).catch(() => {
      setImportBanner({
        kind: 'error',
        text: 'Sync merged in memory, but failed writing to offline IndexedDB store.',
      });
    });
    return true;
  };

  useEffect(() => {
    if (!cameraOpen || !streamRef.current) return;
    const video = videoRef.current;
    if (!video) return;

    video.srcObject = streamRef.current;
    try {
      const playResult = typeof video.play === 'function' ? video.play() : undefined;
      if (playResult && typeof playResult.catch === 'function') {
        void playResult.catch(() => {});
      }
    } catch {
      // Ignore play() errors in headless/restricted environments
    }

    let active = true;
    let collected = [...scannedChunks];

    const scanFrame = () => {
      if (!active || !videoRef.current || !canvasRef.current) return;
      const v = videoRef.current;
      const canvas = canvasRef.current;

      if (v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          const token = code?.data?.trim();
          if (token && token.startsWith('somaloop:v1:') && !collected.includes(token)) {
            const candidate = [...collected, token];
            const decoded = decodeSyncChunks(candidate);
            if (decoded.ok) {
              applyDecodedChunks(candidate);
              collected = [];
              setScannedChunks([]);
              stopCamera();
              return;
            }
            if (decoded.missingParts && decoded.missingParts.length > 0) {
              collected = candidate;
              setScannedChunks(collected);
              setImportBanner({
                kind: 'info',
                text: `Captured ${collected.length} QR chunk(s). Waiting for part(s): ${decoded.missingParts.join(', ')}.`,
              });
            } else {
              setImportBanner((prev) =>
                prev?.kind === 'error' && prev.text === decoded.error
                  ? prev
                  : { kind: 'error', text: decoded.error },
              );
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(scanFrame);
    };

    rafRef.current = requestAnimationFrame(scanFrame);
    return () => {
      active = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraOpen]);

  const handleStartCamera = async () => {
    if (cameraOpen) {
      stopCamera();
      return;
    }
    if (cameraStartingRef.current) {
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setImportBanner({
        kind: 'error',
        text: 'Camera is unavailable on this device. Use Paste Sync Token or Import JSON file.',
      });
      return;
    }

    const sessionId = ++cameraSessionIdRef.current;
    cameraStartingRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      if (unmountedRef.current || cameraSessionIdRef.current !== sessionId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      streamRef.current = stream;
      setScannedChunks([]);
      setImportBanner(null);
      setCameraOpen(true);
    } catch {
      if (!unmountedRef.current && cameraSessionIdRef.current === sessionId) {
        setImportBanner({
          kind: 'error',
          text: 'Camera access denied or unavailable. Use Paste Sync Token or Import JSON file.',
        });
      }
    } finally {
      if (cameraSessionIdRef.current === sessionId) {
        cameraStartingRef.current = false;
      }
    }
  };

  const handleCopyToken = async () => {
    const joined = chunks.join('\n');
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(joined);
        if (!unmountedRef.current) {
          setCopyStatus('Copied token!');
        }
        return;
      }
      if (!unmountedRef.current) {
        setCopyStatus('Copy manually from preview');
      }
    } catch {
      if (!unmountedRef.current) {
        setCopyStatus('Copy manually from preview');
      }
    }
  };

  const handleDownloadJson = () => {
    const payload = {
      format: 'somaloop-sync-packet:v1',
      direction,
      podId: selectedPodId,
      exportedAt: new Date().toISOString(),
      chunks,
    };
    const json = JSON.stringify(payload, null, 2);
    if (typeof URL.createObjectURL !== 'function') return;

    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `somaloop-${selectedPodId.toLowerCase()}-${direction}.json`;
    link.click();
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  };

  const handleImportText = () => {
    const tokens = parseTokenLines(pasteText);
    const ok = applyDecodedChunks(tokens);
    if (ok) {
      setPasteText('');
    }
  };

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const text = await readFileAsText(file);
      const tokens = parseTokenLines(text);
      applyDecodedChunks(tokens);
    } catch {
      setImportBanner({
        kind: 'error',
        text: 'Could not read the selected sync JSON file.',
      });
    }
  };

  return (
    <section className="teacher-section" aria-label="Bidirectional QR Sync">
      <div className="card teacher-section-header">
        <div>
          <h2 className="teacher-section-title">Zero-Wi-Fi Bidirectional QR Sync</h2>
          <p className="teacher-section-subtitle">
            Exchange pod mastery updates and teacher spot-check decisions offline using compact{' '}
            <code>somaloop:v1</code> QR frames.
          </p>
        </div>
      </div>

      <div className="qrsync-grid">
        <article className="card qrsync-card">
          <h3 className="qrsync-card__title">1. Show QR / Export Packet</h3>

          <div className="qrsync-controls">
            <label className="teacher-field">
              <span className="teacher-field__label">Target Pod</span>
              <select
                aria-label="Target Pod"
                className="child-select"
                value={selectedPodId}
                onChange={(e) => {
                  setSelectedPodId(e.target.value);
                  setChunkIndex(0);
                  setCopyStatus(null);
                }}
              >
                {POD_IDS.map((pod) => (
                  <option key={pod} value={pod}>
                    {pod}
                  </option>
                ))}
              </select>
            </label>

            <div className="teacher-domain-toggle" role="group" aria-label="QR Sync Direction">
              <button
                type="button"
                aria-pressed={direction === 'p2t'}
                className={direction === 'p2t' ? 'btn-primary' : ''}
                onClick={() => {
                  setDirection('p2t');
                  setChunkIndex(0);
                  setCopyStatus(null);
                }}
              >
                Pod -&gt; Teacher QR
              </button>
              <button
                type="button"
                aria-pressed={direction === 't2p'}
                className={direction === 't2p' ? 'btn-primary' : ''}
                onClick={() => {
                  setDirection('t2p');
                  setChunkIndex(0);
                  setCopyStatus(null);
                }}
              >
                Teacher -&gt; Pod QR
              </button>
            </div>
          </div>

          <div className="qrsync-meta">
            <span className="status-pill status-pill--info">
              {direction} · {selectedPodId} · {podChildren.length} children
            </span>
            <span className="qrsync-bytes">
              Frame {safeChunkIndex + 1}/{chunks.length} · {activeChunk.length} bytes
            </span>
          </div>

          <div className="qrsync-qr-stage">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR sync frame ${safeChunkIndex + 1} of ${chunks.length}`}
                className="qrsync-qr-img"
              />
            ) : (
              <div className="qrsync-token-fallback">
                <div className="qrsync-token-fallback__label">
                  QR Token Preview ({safeChunkIndex + 1}/{chunks.length})
                </div>
                <code className="qr-token-preview">{activeChunk}</code>
              </div>
            )}
          </div>

          {chunks.length > 1 && (
            <div className="qrsync-pagination">
              <button
                type="button"
                disabled={safeChunkIndex === 0}
                onClick={() => setChunkIndex((i) => Math.max(0, i - 1))}
              >
                ← Prev Frame
              </button>
              <span>
                {safeChunkIndex + 1}/{chunks.length}
              </span>
              <button
                type="button"
                disabled={safeChunkIndex >= chunks.length - 1}
                onClick={() => setChunkIndex((i) => Math.min(chunks.length - 1, i + 1))}
              >
                Next Frame →
              </button>
            </div>
          )}

          <div className="qrsync-export-actions">
            <button type="button" onClick={handleCopyToken}>
              📋 Copy Token
            </button>
            <button type="button" onClick={handleDownloadJson}>
              ⬇ Download .json
            </button>
            {copyStatus && <span className="teacher-inline-note">{copyStatus}</span>}
          </div>
        </article>

        <article className="card qrsync-card">
          <h3 className="qrsync-card__title">2. Scan or Import Sync Packet</h3>

          <div className="qrsync-camera-row">
            <button
              type="button"
              className={cameraOpen ? 'btn-ochre' : 'btn-primary'}
              onClick={handleStartCamera}
            >
              {cameraOpen ? 'Stop Camera' : '📷 Scan QR with Camera'}
            </button>
            {scannedChunks.length > 0 && (
              <span className="status-pill status-pill--info">
                Scanned {scannedChunks.length} chunk(s)
              </span>
            )}
          </div>

          {cameraOpen && (
            <div className="qrsync-video-wrap">
              <video ref={videoRef} playsInline muted className="qrsync-video" />
              <canvas ref={canvasRef} className="sr-only" aria-hidden="true" />
            </div>
          )}

          {importBanner && (
            <div
              role={importBanner.kind === 'error' ? 'alert' : 'status'}
              className={`status-pill qrsync-banner ${
                importBanner.kind === 'error'
                  ? 'status-pill--danger'
                  : importBanner.kind === 'success'
                    ? 'status-pill--success'
                    : 'status-pill--info'
              }`}
            >
              {importBanner.text}
            </div>
          )}

          <label className="teacher-field" htmlFor="paste-sync-token">
            <span className="teacher-field__label">Paste Sync Token</span>
            <textarea
              id="paste-sync-token"
              rows={4}
              className="teacher-textarea"
              placeholder="Paste one or more somaloop:v1:... chunk lines"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
            />
          </label>

          <button type="button" className="btn-primary" onClick={handleImportText}>
            Import Sync Packet
          </button>

          <div className="qrsync-file-box">
            <label htmlFor="qr-json-upload" className="teacher-field__label">
              Import Sync JSON File
            </label>
            <input
              id="qr-json-upload"
              type="file"
              accept=".json,application/json"
              onChange={handleFileUpload}
            />
          </div>
        </article>
      </div>
    </section>
  );
}
