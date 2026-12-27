"use client";

import { useEffect, useRef, useState } from "react";
import { uploadAttachment, deleteAttachment, listAttachments, getAttachmentDownloadUrl } from "@/app/actions/attachments";
import { ATTACHMENT_ACCEPT } from "@/lib/attachmentRules";
import { moduleOf } from "@/lib/permissions";
import { useCan } from "./bench-prefs";
import { Button, Panel } from "./ui";

interface AttachmentItem {
  id: string;
  parentType: string;
  parentId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  storageKey: string;
  label?: string | null;
  createdAt: Date;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileIcon(mime: string, name: string) {
  if (mime.includes("pdf") || name.endsWith(".pdf")) {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-danger">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
        <polyline points="14 2 14 8 20 8"></polyline>
        <line x1="16" y1="13" x2="8" y2="13"></line>
        <line x1="16" y1="17" x2="8" y2="17"></line>
        <polyline points="10 9 9 9 8 9"></polyline>
      </svg>
    );
  }
  if (mime.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(name)) {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-ok">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
        <circle cx="8.5" cy="8.5" r="1.5"></circle>
        <polyline points="21 15 16 10 5 21"></polyline>
      </svg>
    );
  }
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-warn">
      <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path>
      <polyline points="13 2 13 9 20 9"></polyline>
    </svg>
  );
}

export function AttachmentPanel({
  parentType,
  parentId,
  title = "Documents & Files",
  compact = false,
  asPanel = false,
}: {
  parentType: "formula" | "accord" | "ingredient";
  parentId: string;
  title?: string;
  compact?: boolean;
  asPanel?: boolean;
}) {
  const can = useCan();
  const canUpload = can(moduleOf(parentType)!, "edit");
  const [items, setItems] = useState<AttachmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reload = async () => {
    try {
      setLoading(true);
      const res = await listAttachments(parentType, parentId);
      setItems(res as unknown as AttachmentItem[]);
      setLoadError(false);
    } catch (err) {
      console.error("Failed to load attachments:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (parentId) {
      void reload();
    }
  }, [parentType, parentId]);

  const handleUpload = async (file: File) => {
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("parentType", parentType);
      fd.set("parentId", parentId);
      const res = await uploadAttachment(fd);
      if (res.ok) {
        await reload();
      } else {
        setUploadError(res.error ?? "Upload failed");
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Error uploading file");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDelete = async (item: AttachmentItem) => {
    const id = item.id;
    // A deleted file does not go to Deleted items, so this is the only chance to stop.
    if (!window.confirm(`Delete "${item.fileName}"? This cannot be undone.`)) return;
    try {
      const res = await deleteAttachment(id);
      if (res.ok) {
        setItems((prev) => prev.filter((x) => x.id !== id));
      }
    } catch (err) {
      console.error("Delete failed:", err);
    }
  };

  const handleDownload = async (item: AttachmentItem) => {
    try {
      const res = await getAttachmentDownloadUrl(item.id);
      if (res.ok && res.url) {
        const a = document.createElement("a");
        a.href = res.url;
        a.download = res.fileName || item.fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } catch (err) {
      console.error("Download failed:", err);
    }
  };

  const bodyContent = (
    <div className={`space-y-2.5 ${asPanel ? (compact ? "p-2.5" : "p-3.5") : ""}`}>
      <input
        ref={fileInputRef}
        type="file"
        accept={ATTACHMENT_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleUpload(file);
        }}
      />

      {uploadError && (
        <div className="p-2 rounded bg-danger/10 border border-danger/30 text-danger text-[11px]">
          {uploadError}
        </div>
      )}

      {loading ? (
        <div className="py-4 text-center text-xs text-mute">Loading documents…</div>
      ) : loadError ? (
        <div className="p-2 rounded bg-danger/10 border border-danger/30 text-danger text-[11px]">
          The documents could not be loaded. Reload the page to try again.
        </div>
      ) : items.length === 0 ? (
        <div className="p-4 rounded border border-dashed border-ink-700 text-center space-y-1 bg-ink-950/40">
          <p className="text-xs text-dim">No documents uploaded yet</p>
          {canUpload && (
            <p className="text-[11px] text-mute max-w-sm mx-auto">
              Upload SDS sheets, TDS certificates, quotes, GCMS lab analyses or batch testing notes.
            </p>
          )}
        </div>
      ) : (
        <div className="divide-y divide-ink-850 rounded border border-ink-700 bg-ink-900/60 overflow-hidden">
          {items.map((item) => (
            <div key={item.id} className="p-2.5 flex items-center justify-between gap-3 hover:bg-ink-850/50 transition-colors">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span className="shrink-0 p-1.5 rounded bg-ink-950 border border-ink-800">
                  {getFileIcon(item.fileType, item.fileName)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-bright truncate" title={item.fileName}>
                    {item.fileName}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-mute font-mono">
                    <span>{formatBytes(item.fileSize)}</span>
                    <span>•</span>
                    <span>{new Date(item.createdAt).toISOString().slice(0, 10)}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownload(item)}
                  className="px-2 py-1 text-[11px] rounded bg-ink-800 hover:bg-ink-700 text-jade hover:text-bright transition-colors"
                >
                  Download
                </button>
                {can(moduleOf(parentType)!, "full") && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    className="px-2 py-1 text-[11px] rounded bg-ink-800 hover:bg-ink-700 text-mute hover:text-danger transition-colors"
                    title="Delete file"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (asPanel) {
    return (
      <Panel
        title={
          <span className="flex items-center gap-2">
            <span>{title}</span>
            <span className="text-[11px] font-mono text-mute px-1.5 py-0.5 rounded bg-ink-950 border border-ink-800">
              {items.length}
            </span>
          </span>
        }
        right={
          canUpload && (
            <Button
              type="button"
              variant="default"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="!py-1 !text-[11px]"
            >
              {uploading ? "Uploading…" : "+ Upload"}
            </Button>
          )
        }
      >
        {bodyContent}
      </Panel>
    );
  }

  return (
    <div className={`space-y-2.5 ${compact ? "p-2.5" : "p-3.5"}`}>
      <div className="flex items-center justify-between border-b border-ink-800 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-bright">{title}</span>
          <span className="text-[11px] font-mono text-mute px-1.5 py-0.5 rounded bg-ink-900 border border-ink-800">
            {items.length}
          </span>
        </div>
        {canUpload && (
          <div>
            <Button
              type="button"
              variant="default"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="!py-1 !text-[11px]"
            >
              {uploading ? "Uploading…" : "+ Upload Document"}
            </Button>
          </div>
        )}
      </div>
      {bodyContent}
    </div>
  );
}

