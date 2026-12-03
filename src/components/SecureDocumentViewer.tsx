import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ShieldAlert,
  Lock,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  X,
  AlertTriangle,
  Fingerprint,
  Download,
  Loader2
} from 'lucide-react';
import { ProtectedDocument, UserSession, SecurityAuditLog } from '../types';
import { loadPdfBlobUrl } from '../utils/pdfStorage';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface SecureDocumentViewerProps {
  document: ProtectedDocument;
  currentUser: UserSession;
  onClose: () => void;
  onLogSecurityEvent?: (log: Omit<SecurityAuditLog, 'id'>) => void;
}

export const SecureDocumentViewer: React.FC<SecureDocumentViewerProps> = ({
  document: doc,
  currentUser,
  onClose,
  onLogSecurityEvent
}) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [numPages, setNumPages] = useState(doc.totalPages || 1);
  const [zoom, setZoom] = useState(1.0);
  const [isShieldActive, setIsShieldActive] = useState(false);
  const [securityToast, setSecurityToast] = useState<{ message: string; type: 'warning' | 'alert' } | null>(null);
  const [isWatermarkVisible] = useState(true);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [resolvedPdfUrl, setResolvedPdfUrl] = useState<string | null>(doc.pdfUrl ? encodeURI(doc.pdfUrl) : null);
  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [isLoadingPdf, setIsLoadingPdf] = useState<boolean>(true);
  const [isRenderingPage, setIsRenderingPage] = useState<boolean>(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  const studentName = currentUser.name;
  const rollNo = currentUser.studentDetails?.rollNo || currentUser.role;
  const userIp = currentUser.studentDetails?.ipAddress || '127.0.0.1';
  const currentTimestamp = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'medium'
  });

  const triggerToast = useCallback((message: string, type: 'warning' | 'alert' = 'warning') => {
    setSecurityToast({ message, type });
    const timer = setTimeout(() => setSecurityToast(null), 3500);
    return () => clearTimeout(timer);
  }, []);

  const recordEvent = useCallback(
    (action: SecurityAuditLog['action'], details: string, status: SecurityAuditLog['status'] = 'BLOCKED') => {
      if (onLogSecurityEvent) {
        onLogSecurityEvent({
          timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
          actorName: `${currentUser.name} (${rollNo})`,
          actorRole: currentUser.role,
          action,
          documentTitle: doc.title,
          ipAddress: userIp.split(' ')[0],
          status,
          details
        });
      }
    },
    [currentUser, rollNo, userIp, doc.title, onLogSecurityEvent]
  );

  // Admin-only real PDF download handler
  const handleAdminDownload = async () => {
    if (currentUser.role !== 'ADMIN') {
      triggerToast('Download prohibited: Only administrators can download decrypted documents.', 'alert');
      recordEvent('PRINT_ATTEMPT_BLOCKED', 'Non-admin attempted to download document', 'BLOCKED');
      return;
    }

    let downloadHref = resolvedPdfUrl;
    if (!downloadHref && doc.storageKey) {
      downloadHref = await loadPdfBlobUrl(doc.storageKey);
    }

    if (!downloadHref) {
      triggerToast('PDF file stream is unavailable for download.', 'alert');
      return;
    }

    recordEvent('ADMIN_DECRYPT_DOWNLOAD', 'Administrator downloaded original PDF file', 'LOGGED');
    const element = document.createElement('a');
    element.href = downloadHref;
    element.download = doc.fileName || `${doc.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    triggerToast('Admin PDF download initiated.', 'warning');
  };

  // Resolve PDF URL (static path or IndexedDB stored blob) & load PDFDocumentProxy
  useEffect(() => {
    let cancelled = false;
    let activeLoadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let createdObjectUrl: string | null = null;

    async function initPdf() {
      setIsLoadingPdf(true);
      setPdfError(null);
      setLoadProgress(0);
      setCurrentPage(1);

      try {
        let sourceUrl = doc.pdfUrl ? encodeURI(doc.pdfUrl) : null;

        if (doc.storageKey) {
          const idbUrl = await loadPdfBlobUrl(doc.storageKey);
          if (idbUrl) {
            sourceUrl = idbUrl;
            createdObjectUrl = idbUrl;
          }
        }

        if (!sourceUrl) {
          throw new Error('No PDF source found for this material.');
        }

        if (cancelled) return;
        setResolvedPdfUrl(sourceUrl);

        activeLoadingTask = pdfjsLib.getDocument({
          url: sourceUrl,
          rangeChunkSize: 65536 * 8,
          disableAutoFetch: false
        });

        activeLoadingTask.onProgress = (progressData: { loaded: number; total: number }) => {
          if (progressData.total > 0 && !cancelled) {
            setLoadProgress(Math.min(100, Math.round((progressData.loaded / progressData.total) * 100)));
          }
        };

        const loadedPdf = await activeLoadingTask.promise;
        if (cancelled) {
          activeLoadingTask.destroy().catch(() => {});
          return;
        }

        setPdfDoc(loadedPdf);
        setNumPages(loadedPdf.numPages);
        setIsLoadingPdf(false);
      } catch (err: any) {
        if (!cancelled) {
          console.error('Failed to load PDF in SecureDocumentViewer:', err);
          setPdfError(err?.message || 'Unable to load encrypted PDF stream.');
          setIsLoadingPdf(false);
        }
      }
    }

    initPdf();

    return () => {
      cancelled = true;
      if (activeLoadingTask) {
        activeLoadingTask.destroy().catch(() => {});
      }
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [doc.id, doc.pdfUrl, doc.storageKey]);

  // Cleanup rendered resources on document swap or unmount
  useEffect(() => {
    return () => {
      if (pdfDoc) {
        pdfDoc.cleanup().catch(() => {});
      }
    };
  }, [pdfDoc]);

  // Window blur & visibility monitoring (Anti-screen capture & app switcher shield)
  useEffect(() => {
    const handleBlur = () => {
      setIsShieldActive(true);
      triggerToast('Security Shield Engaged: Document hidden while window focus is lost.', 'alert');
      recordEvent('TAB_SWITCH_BLUR', 'Window lost focus or snipping tool activated; screen covered', 'FLAGGED');
    };

    const handleFocus = () => {
      setTimeout(() => {
        setIsShieldActive(false);
      }, 350);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setIsShieldActive(true);
        recordEvent('TAB_SWITCH_BLUR', 'Document tab switched out of active view', 'LOGGED');
      } else {
        setTimeout(() => setIsShieldActive(false), 350);
      }
    };

    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [triggerToast, recordEvent]);

  // Keyboard shortcut traps: Prevent Print, Save, Screen Capture, DevTools
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        e.stopPropagation();
        triggerToast('Printing is strictly prohibited for Sriyam proprietary materials.', 'alert');
        recordEvent('PRINT_ATTEMPT_BLOCKED', 'User pressed Print shortcut (Ctrl+P / Cmd+P)', 'BLOCKED');
        return false;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        e.stopPropagation();
        triggerToast('Direct download/save is disabled. Read-only access enabled.', 'alert');
        recordEvent('DOCUMENT_VIEWED', 'User attempted Save shortcut (Ctrl+S / Cmd+S)', 'BLOCKED');
        return false;
      }

      if (e.key === 'PrintScreen') {
        e.preventDefault();
        setIsShieldActive(true);
        triggerToast('Screen Capture detected! Incident logged.', 'alert');
        recordEvent('SCREEN_CAPTURE_BLOCKED', 'PrintScreen key pressed.', 'BLOCKED');
        try {
          navigator.clipboard.writeText('Security Warning: Screenshot of Sriyam proprietary materials is prohibited.');
        } catch (_) {}
        setTimeout(() => setIsShieldActive(false), 1200);
      }

      if (
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'I' || e.key === 'i' || e.key === 'C' || e.key === 'c'))
      ) {
        e.preventDefault();
        triggerToast('Developer Tools access is restricted in Secure Viewer.', 'alert');
        return false;
      }

      if (e.key === 'ArrowRight') {
        setCurrentPage(p => Math.min(numPages, p + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentPage(p => Math.max(1, p - 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [triggerToast, recordEvent, numPages]);

  // Render active PDF page onto HTML5 Canvas + bake dynamic forensic watermark
  useEffect(() => {
    let cancelled = false;

    async function renderPage() {
      const canvas = canvasRef.current;
      if (!canvas || !pdfDoc) return;

      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch (_) {}
        renderTaskRef.current = null;
      }

      setIsRenderingPage(true);

      try {
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        // Fit width comfortably (~820px at 100% zoom) with HiDPI sharpness
        const unscaledViewport = page.getViewport({ scale: 1 });
        const targetCssWidth = 820 * zoom;
        const cssScale = targetCssWidth / unscaledViewport.width;
        const dpr = Math.min(window.devicePixelRatio || 2, 2.5);

        const renderViewport = page.getViewport({ scale: cssScale * dpr });
        const cssViewport = page.getViewport({ scale: cssScale });

        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();

        const task = page.render({
          canvasContext: ctx,
          viewport: renderViewport,
          canvas
        });
        renderTaskRef.current = task;

        await task.promise;
        if (cancelled) return;

        // Bake forensic dynamic watermark onto rendered PDF canvas pixels
        if (isWatermarkVisible) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.rotate((-25 * Math.PI) / 180);

          const watermarkText = `SRIYAM • ${studentName.toUpperCase()} • ${rollNo} • ${userIp.split(' ')[0]} • ${currentTimestamp}`;
          ctx.font = '600 12px "JetBrains Mono", monospace';
          ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';

          const w = cssViewport.width;
          const h = cssViewport.height;
          for (let wx = -w; wx < w * 2; wx += 360) {
            for (let wy = -h; wy < h * 2; wy += 120) {
              ctx.fillText(watermarkText, wx, wy);
            }
          }
          ctx.restore();
        }
      } catch (err: any) {
        if (err?.name !== 'RenderingCancelledException' && !cancelled) {
          console.error('Error rendering PDF page:', err);
        }
      } finally {
        if (!cancelled) {
          setIsRenderingPage(false);
        }
      }
    }

    renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch (_) {}
      }
    };
  }, [pdfDoc, currentPage, zoom, isWatermarkVisible, studentName, rollNo, userIp, currentTimestamp]);

  const handlePageJump = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10);
    if (!Number.isNaN(val)) {
      setCurrentPage(Math.max(1, Math.min(numPages, val)));
    }
  };

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => {
        e.preventDefault();
        triggerToast('Right-click menu is disabled on protected materials.');
        recordEvent('COPY_ATTEMPT_BLOCKED', 'User right-clicked on canvas document', 'BLOCKED');
      }}
      onDragStart={(e) => e.preventDefault()}
      className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex flex-col select-none drm-protected-surface text-slate-100"
    >
      {/* Top Security Banner */}
      <div className="bg-slate-900 border-b border-slate-800 px-6 py-3 flex items-center justify-between flex-wrap gap-3 shadow-lg">
        <div className="flex items-center space-x-4">
          <div className="p-2 bg-emerald-950/80 border border-emerald-500/30 rounded-lg text-emerald-400 flex items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-semibold tracking-wide">SECURE DRM ACTIVE</span>
          </div>

          <div>
            <h2 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
              <span className="truncate max-w-md">{doc.title}</span>
              <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-950/80 text-amber-300 border border-amber-800/40 shrink-0">
                Read-Only
              </span>
            </h2>
            <p className="text-xs text-slate-400 flex items-center gap-2">
              <span>{doc.subject}</span>
              <span>•</span>
              <span>{doc.fileName || 'Protected PDF'}</span>
              <span>•</span>
              <span className="text-emerald-400 font-mono">Stream: Encrypted Canvas</span>
            </p>
          </div>
        </div>

        {/* Forensic Watermark Badge */}
        <div className="hidden xl:flex items-center gap-3 bg-slate-800/60 border border-slate-700/60 px-3.5 py-1.5 rounded-lg text-xs font-mono text-slate-300">
          <Fingerprint className="w-4 h-4 text-emerald-400 animate-pulse" />
          <span>
            Watermarked to: <strong className="text-white">{studentName}</strong> ({rollNo})
          </span>
        </div>

        {/* Toolbar Controls */}
        <div className="flex items-center flex-wrap gap-2.5">
          {/* Zoom controls */}
          <div className="flex items-center bg-slate-800 rounded-xl border border-slate-700 p-1">
            <button
              onClick={() => setZoom(prev => Math.max(0.5, Number((prev - 0.1).toFixed(1))))}
              className="px-2.5 py-1.5 hover:bg-slate-700 rounded-lg text-slate-200 hover:text-white transition flex items-center gap-1 text-xs font-bold"
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono font-bold px-2 text-emerald-400">{Math.round(zoom * 100)}%</span>
            <button
              onClick={() => setZoom(prev => Math.min(2.0, Number((prev + 0.1).toFixed(1))))}
              className="px-2.5 py-1.5 hover:bg-slate-700 rounded-lg text-slate-200 hover:text-white transition flex items-center gap-1 text-xs font-bold"
              title="Zoom In"
              aria-label="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {/* Page navigation */}
          <div className="flex items-center bg-slate-800 rounded-xl border border-slate-700 p-1">
            <button
              disabled={currentPage <= 1 || isLoadingPdf}
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              className="px-2.5 py-1.5 hover:bg-slate-700 disabled:opacity-40 rounded-lg text-slate-200 hover:text-white transition flex items-center gap-1 text-xs font-bold cursor-pointer"
              title="Previous Page"
              aria-label="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Prev</span>
            </button>
            <div className="flex items-center gap-1.5 px-2.5 text-xs font-bold text-white">
              <span>Page</span>
              <input
                type="number"
                min={1}
                max={numPages}
                value={currentPage}
                onChange={handlePageJump}
                aria-label="Page number"
                className="w-12 bg-slate-900 border border-slate-600 rounded px-1.5 py-0.5 text-center text-xs font-mono text-emerald-300 focus:outline-none focus:border-emerald-400"
              />
              <span className="text-slate-400">of {numPages}</span>
            </div>
            <button
              disabled={currentPage >= numPages || isLoadingPdf}
              onClick={() => setCurrentPage(p => Math.min(numPages, p + 1))}
              className="px-2.5 py-1.5 hover:bg-slate-700 disabled:opacity-40 rounded-lg text-slate-200 hover:text-white transition flex items-center gap-1 text-xs font-bold cursor-pointer"
              title="Next Page"
              aria-label="Next Page"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Admin Download vs Non-Admin Prohibited Badge */}
          {currentUser.role === 'ADMIN' ? (
            <button
              onClick={handleAdminDownload}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-lg transition border border-emerald-400 cursor-pointer"
              title="Super Admin Privilege: Download Original PDF"
            >
              <Download className="w-4 h-4" />
              <span>Admin Download PDF</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 px-3 py-2 bg-slate-800 rounded-xl text-slate-300 text-xs border border-slate-700 font-bold">
              <Lock className="w-4 h-4 text-amber-400" />
              <span>Reading Safe (Downloads Disabled)</span>
            </div>
          )}

          {/* Close Button */}
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs transition border border-rose-400 cursor-pointer shadow-lg"
            title="Close Document Viewer"
            aria-label="Close Document Viewer"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Security Toast Warning */}
      {securityToast && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 transition-all duration-300 animate-in fade-in slide-in-from-top-4">
          <div
            className={`flex items-center gap-2.5 px-4 py-2.5 rounded-lg shadow-2xl border text-sm font-medium ${
              securityToast.type === 'alert'
                ? 'bg-rose-950 text-rose-200 border-rose-500/50 shadow-rose-950/50'
                : 'bg-amber-950 text-amber-200 border-amber-500/50 shadow-amber-950/50'
            }`}
          >
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 animate-bounce" />
            <span>{securityToast.message}</span>
          </div>
        </div>
      )}

      {/* Viewer Main Viewport */}
      <div className="flex-1 overflow-auto p-6 flex justify-center items-start bg-slate-950 relative">
        {/* Anti-Screen Capture Shield */}
        {isShieldActive && (
          <div
            onClick={() => setIsShieldActive(false)}
            className="absolute inset-0 z-40 bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center cursor-pointer"
          >
            <div className="max-w-md p-8 bg-slate-900/90 rounded-2xl border border-red-500/30 shadow-2xl flex flex-col items-center">
              <div className="w-16 h-16 rounded-full bg-red-950/80 border border-red-500/40 flex items-center justify-center mb-4 text-red-400">
                <ShieldAlert className="w-8 h-8 animate-pulse" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Screen Protection Active</h3>
              <p className="text-sm text-slate-300 mb-6 leading-relaxed">
                Document contents were temporarily shielded because the window lost focus or a screenshot/recording utility was suspected.
              </p>
              <div className="px-4 py-2 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
                Click anywhere to resume viewing
              </div>
            </div>
          </div>
        )}

        {isLoadingPdf ? (
          <div className="my-auto flex flex-col items-center justify-center p-10 bg-slate-900/80 border border-slate-800 rounded-2xl max-w-sm w-full text-center space-y-4">
            <Loader2 className="w-9 h-9 text-emerald-400 animate-spin" />
            <div>
              <h3 className="text-sm font-bold text-white">Decrypting & Streaming PDF</h3>
              <p className="text-xs text-slate-400 mt-1">{doc.fileName || doc.title}</p>
            </div>
            <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
              <div
                className="bg-emerald-500 h-full transition-all duration-200"
                style={{ width: `${Math.max(8, loadProgress)}%` }}
              />
            </div>
            <span className="text-[11px] font-mono text-emerald-400">
              {loadProgress > 0 ? `${loadProgress}% loaded` : 'Establishing secure safe stream...'}
            </span>
          </div>
        ) : pdfError ? (
          <div className="my-auto max-w-md p-8 bg-slate-900 border border-rose-500/30 rounded-2xl text-center space-y-3">
            <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto" />
            <h3 className="text-sm font-bold text-white">Unable to Load Document</h3>
            <p className="text-xs text-slate-400">{pdfError}</p>
          </div>
        ) : (
          <div className="relative shadow-2xl rounded-sm overflow-hidden border border-slate-700 bg-white">
            <canvas ref={canvasRef} className="block" />

            {isRenderingPage && (
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-slate-900/80 text-emerald-300 text-[11px] font-mono flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Rendering page {currentPage}...</span>
              </div>
            )}

            {/* Additional Top Layer Transparent Watermark */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none opacity-20 overflow-hidden flex flex-col justify-around rotate-[-25deg] select-none"
            >
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="whitespace-nowrap text-xs font-mono font-bold tracking-widest text-slate-950/80">
                  SRIYAM SCHOOL • {studentName.toUpperCase()} • {rollNo} • {userIp.split(' ')[0]} • PROTECTED MATERIAL
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Status / Protection Notice */}
      <div className="bg-slate-900/90 border-t border-slate-800 px-6 py-2.5 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
            Forensic Watermarking Online
          </span>
          <span className="hidden sm:inline text-slate-600">|</span>
          <span className="hidden sm:inline">
            Direct Download:{' '}
            {currentUser.role === 'ADMIN' ? (
              <strong className="text-emerald-400 font-mono">ADMIN AUTHORIZED</strong>
            ) : (
              <strong className="text-red-400 font-mono">DISABLED</strong>
            )}
          </span>
          <span className="hidden sm:inline text-slate-600">|</span>
          <span className="hidden sm:inline">
            Screen Capture Shield: <strong className="text-emerald-400 font-mono">ENGAGED</strong>
          </span>
        </div>

        <div className="flex items-center gap-4">
          <span className="text-[11px] text-slate-500">Sriyam School Safe • DRM Canvas Viewer</span>
        </div>
      </div>
    </div>
  );
};
