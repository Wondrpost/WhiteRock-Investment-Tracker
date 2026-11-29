"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

import { btnIcon, textMuted } from "@/components/ui";

interface ModalProps {
  title: string;
  description?: string;
  onClose: () => void;
  /** When false (e.g. while submitting), Esc, backdrop and the close button are ignored. */
  dismissible?: boolean;
  children: ReactNode;
}

/**
 * Native <dialog> shown with showModal(): focus trapping, Esc handling and inert background
 * come from the browser. Mount it to open and unmount it to close.
 */
export default function Modal({ title, description, onClose, dismissible = true, children }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressStartedOnBackdrop = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const requestClose = () => {
    if (dismissible) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Esc: keep the dialog under React's control instead of letting the browser close it.
        event.preventDefault();
        requestClose();
      }}
      onMouseDown={(event) => {
        pressStartedOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        // Only close when both press and release hit the backdrop (not a text-selection drag).
        if (pressStartedOnBackdrop.current && event.target === event.currentTarget) requestClose();
      }}
      className="m-auto w-[calc(100%_-_2rem)] max-w-lg overflow-visible rounded-2xl border border-neutral-200/80 bg-white p-0 text-neutral-900 shadow-2xl shadow-neutral-900/10 backdrop:bg-neutral-900/30 backdrop:backdrop-blur-[2px] dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 dark:shadow-black/40 dark:backdrop:bg-black/60"
    >
      <div className="max-h-[calc(100dvh_-_4rem)] overflow-y-auto p-6">
        <header className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-base font-semibold tracking-tight">
              {title}
            </h2>
            {description && <p className={`mt-1 text-sm ${textMuted}`}>{description}</p>}
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={!dismissible}
            aria-label="Tutup"
            className={btnIcon}
          >
            <X size={16} aria-hidden />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
