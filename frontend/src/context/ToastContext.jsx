import { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info } from 'lucide-react';
import './ToastContext.css';

const ToastContext = createContext();

const EXIT_ANIMATION_MS = 240;

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const timersRef = useRef(new Map());

    const clearToastTimers = useCallback((id) => {
        const entry = timersRef.current.get(id);
        if (entry) {
            if (entry.exitTimer) clearTimeout(entry.exitTimer);
            if (entry.removeTimer) clearTimeout(entry.removeTimer);
            timersRef.current.delete(id);
        }
    }, []);

    const removeToast = useCallback((id) => {
        clearToastTimers(id);
        setToasts((prev) =>
            prev.map((t) => (t.id === id ? { ...t, exiting: true } : t))
        );
        const removeTimer = setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
            timersRef.current.delete(id);
        }, EXIT_ANIMATION_MS);
        timersRef.current.set(id, { exitTimer: null, removeTimer });
    }, [clearToastTimers]);

    const showToast = useCallback((message, type = 'info', duration = 3000) => {
        const id = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        const newToast = { id, message, type, exiting: false };

        setToasts((prev) => [...prev, newToast]);

        if (duration > 0) {
            const exitDelay = Math.max(0, duration - EXIT_ANIMATION_MS);
            const exitTimer = setTimeout(() => {
                setToasts((prev) =>
                    prev.map((t) => (t.id === id ? { ...t, exiting: true } : t))
                );
            }, exitDelay);

            const removeTimer = setTimeout(() => {
                setToasts((prev) => prev.filter((t) => t.id !== id));
                timersRef.current.delete(id);
            }, duration);

            timersRef.current.set(id, { exitTimer, removeTimer });
        }

        return id;
    }, []);

    useEffect(() => {
        const timers = timersRef.current;
        return () => {
            timers.forEach((entry) => {
                if (entry.exitTimer) clearTimeout(entry.exitTimer);
                if (entry.removeTimer) clearTimeout(entry.removeTimer);
            });
            timers.clear();
        };
    }, []);

    return (
        <ToastContext.Provider value={{ showToast, removeToast }}>
            {children}
            <div className="toast-container" role="region" aria-label="Notifications" aria-live="polite">
                {toasts.map((toast) => (
                    <div
                        key={toast.id}
                        className={`toast-item toast-${toast.type} ${toast.exiting ? 'toast-exiting' : ''}`}
                        role="status"
                    >
                        <div className="toast-icon" aria-hidden="true">
                            {toast.type === 'success' && <CheckCircle2 size={18} strokeWidth={2.5} />}
                            {toast.type === 'error' && <XCircle size={18} strokeWidth={2.5} />}
                            {toast.type === 'warning' && <AlertTriangle size={18} strokeWidth={2.5} />}
                            {toast.type === 'info' && <Info size={18} strokeWidth={2.5} />}
                        </div>
                        <span className="toast-message">{toast.message}</span>
                        <button
                            type="button"
                            className="toast-close"
                            onClick={() => removeToast(toast.id)}
                            aria-label="Dismiss notification"
                        >
                            &times;
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
    const context = useContext(ToastContext);
    if (!context) {
        return {
            showToast: (msg) => console.log('Toast:', msg),
            removeToast: () => {}
        };
    }
    return context;
}

export default ToastProvider;
