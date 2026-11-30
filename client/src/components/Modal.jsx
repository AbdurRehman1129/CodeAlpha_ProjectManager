import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

// Open modals, oldest first. Esc closes only the newest, so a confirm dialog on top of
// another dialog does not close both.
const openModals = [];

// Centered dialog. Closes with Esc, the X button, or a click on the dark background.
export default function Modal({ title, onClose, children, small = false, wide = false }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const me = {};
    openModals.push(me);
    const onKey = (e) => {
      if (e.key === 'Escape' && openModals[openModals.length - 1] === me) closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    // If nothing inside grabbed focus (an autoFocus field), focus the dialog itself
    if (dialogRef.current && !dialogRef.current.contains(document.activeElement)) dialogRef.current.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      openModals.splice(openModals.indexOf(me), 1);
      if (!openModals.length) document.body.classList.remove('modal-open');
    };
  }, []);

  return createPortal(
    <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        className={`modal card${small ? ' modal-sm' : ''}${wide ? ' modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={dialogRef}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
