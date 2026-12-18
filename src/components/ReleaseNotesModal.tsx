import React, { useEffect, useRef } from 'react';
import { History, Sparkles, Wrench, X } from 'lucide-react';
import { APP_VERSION, RELEASE_NOTES } from '../data/changelog';

interface ReleaseNotesModalProps {
  open: boolean;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const ReleaseNotesModal: React.FC<ReleaseNotesModalProps> = ({ open, onClose }) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const container = dialogRef.current;

    if (container) {
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement
      );
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && container) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (focusables.length === 0) {
          e.preventDefault();
          container.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !container.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !container.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="sketch-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Release Notes and Changelog"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} className="changelog-modal" tabIndex={-1}>
        <div className="changelog-header">
          <div className="changelog-title-wrap">
            <History size={16} />
            <span>FloraCAD Release Notes</span>
            <span className="version-pill">{APP_VERSION}</span>
          </div>
          <button type="button" className="btn-secondary sketch-close-btn" onClick={onClose}>
            <X size={14} />
            <span>Close</span>
          </button>
        </div>

        <div className="changelog-scroll">
          {RELEASE_NOTES.map((rel) => (
            <div key={rel.version} className="changelog-entry">
              <div className="changelog-entry-head">
                <span className="changelog-ver">{rel.version}</span>
                <span className="changelog-entry-title">{rel.title}</span>
                <span className="changelog-date">{rel.date}</span>
              </div>

              {rel.features.length > 0 && (
                <div className="changelog-group">
                  <div className="changelog-group-label">
                    <Sparkles size={12} /> Features &amp; Improvements
                  </div>
                  <ul>
                    {rel.features.map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}

              {rel.fixes.length > 0 && (
                <div className="changelog-group">
                  <div className="changelog-group-label">
                    <Wrench size={12} /> Bug Fixes
                  </div>
                  <ul>
                    {rel.fixes.map((fx, idx) => (
                      <li key={idx}>{fx}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
