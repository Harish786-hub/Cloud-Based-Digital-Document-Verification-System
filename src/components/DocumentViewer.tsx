import { useEffect, useState } from 'react';
import { Download, FileWarning, Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import { fetchDocumentBlob } from '../lib/api';

interface DocumentViewerProps {
  documentId: string;
  documentName: string;
  mimeType: string;
}

export function DocumentViewer({ documentId, documentName, mimeType }: DocumentViewerProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [resolvedMime, setResolvedMime] = useState<string>(mimeType);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);
    setError(null);
    setZoom(1);

    fetchDocumentBlob(documentId, false)
      .then(({ blob, contentType }) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setResolvedMime(contentType);
        setObjectUrl(createdUrl);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load document preview.');
        setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [documentId]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const { blob } = await fetchDocumentBlob(documentId, true);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = documentName || 'document';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloading(false);
    }
  };

  const isPdf = resolvedMime.includes('pdf');

  return (
    <div className="flex flex-col h-full bg-slate-100 rounded-lg border border-slate-200 overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-white border-b border-slate-200">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900 truncate">{documentName}</p>
          <p className="text-xs text-slate-500 font-mono">{resolvedMime}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {!isPdf && objectUrl && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                aria-label="Zoom out document"
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                aria-label="Zoom in document"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{downloading ? 'Saving...' : 'Download'}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-[340px] max-h-[65vh] overflow-auto flex items-center justify-center p-4">
        {loading && (
          <div className="flex flex-col items-center gap-2 text-slate-600">
            <Loader2 className="h-6 w-6 animate-spin text-blue-700" aria-hidden="true" />
            <span className="text-xs font-medium">Loading secure preview...</span>
          </div>
        )}

        {!loading && error && (
          <div className="max-w-xs text-center space-y-2">
            <FileWarning className="h-7 w-7 text-red-600 mx-auto" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-900">Preview unavailable</p>
            <p className="text-xs text-slate-600 leading-relaxed">{error}</p>
          </div>
        )}

        {!loading && !error && objectUrl && isPdf && (
          <iframe
            src={objectUrl}
            title={`Document preview for ${documentName}`}
            sandbox="allow-same-origin"
            className="w-full h-[520px] bg-white rounded border border-slate-200"
          />
        )}

        {!loading && !error && objectUrl && !isPdf && (
          <img
            src={objectUrl}
            alt={`Uploaded identity document ${documentName}`}
            style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
            className="max-w-full max-h-[520px] rounded border border-slate-200 bg-white object-contain transition-transform duration-150"
          />
        )}
      </div>
    </div>
  );
}
