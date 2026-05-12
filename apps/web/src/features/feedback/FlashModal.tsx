import type { FlashMessage } from "./messages";

type FlashModalProps = {
  flash: FlashMessage | null;
  onClose: () => void;
};

export function FlashModal({ flash, onClose }: FlashModalProps) {
  if (!flash) {
    return null;
  }

  return (
    <div className="modal-overlay" role="presentation" onClick={onClose}>
      <div
        className={`modal-card modal-card-${flash.tone}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="flash-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h3 id="flash-modal-title">{flash.message}</h3>
        <button className="modal-button" type="button" onClick={onClose}>
          확인
        </button>
      </div>
    </div>
  );
}
