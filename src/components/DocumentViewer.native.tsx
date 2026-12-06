import { createPortal } from "react-dom";

// Native test builds intentionally omit the embedded PDF.js renderer.
export function DocumentViewer({ name, onClose }: {
  url: string;
  name: string;
  size?: number;
  onClose: () => void;
}) {
  return createPortal(
    <div className="doc-viewer" role="dialog" aria-modal="true" aria-label={name}>
      <header className="doc-viewer-bar">
        <button type="button" className="btn btn-ghost doc-viewer-back" onClick={onClose}>← Back</button>
        <span className="doc-viewer-title">{name}</span>
      </header>
      <div className="doc-viewer-fallback">
        <p>PDF preview is temporarily unavailable in this native test build.</p>
        <button type="button" className="btn btn-primary" onClick={onClose}>← Back</button>
      </div>
    </div>,
    document.body,
  );
}
