import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";

type Props = { open: boolean; onClose: () => void; title: string; children: ReactNode };

/** A panel that slides in from the bottom. */
export function Sheet({ open, onClose, title, children }: Props) {
    const ref = useRef<HTMLDialogElement>(null);
    const id = useId();

    useEffect(() => {
        if (open) ref.current!.showModal();
        else ref.current!.close();
    }, [open]);

    return (
        <dialog
            ref={ref}
            aria-labelledby={id}
            // only for Escape and the back gesture, this event also follows a close from outside
            onClose={() => open && onClose()}
            // the content fills the dialog, so a click on the dialog itself is one next to it
            onClick={event => event.target === ref.current && onClose()}
        >
            <div className="sheet">
                <div className="sheet-head">
                    <h2 id={id}>{title}</h2>
                    <button onClick={onClose}>Fertig</button>
                </div>
                <div className="sheet-body">{children}</div>
            </div>
        </dialog>
    );
}
