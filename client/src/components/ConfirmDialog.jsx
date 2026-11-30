import Modal from './Modal.jsx';

// <ConfirmDialog title="Delete?" message="..." confirmText="Delete" busy={saving} onConfirm={...} onCancel={...} />
export default function ConfirmDialog({ title, message, confirmText = 'Delete', danger = true, busy = false, onConfirm, onCancel }) {
  return (
    <Modal title={title} onClose={onCancel} small>
      <div className="modal-body">
        <p className="confirm-text">{message}</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel} autoFocus>Cancel</button>
          <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
            {busy ? 'Please wait…' : confirmText}
          </button>
        </div>
      </div>
    </Modal>
  );
}
