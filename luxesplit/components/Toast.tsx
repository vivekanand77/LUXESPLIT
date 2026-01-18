
import React from 'react';
import { useApp } from '../store';
import { CheckCircle2, XCircle, Info, AlertTriangle, X } from 'lucide-react';
import { ToastType } from '../types';

export const ToastContainer: React.FC = () => {
    const { toasts, removeToast } = useApp();

    return (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[100] w-full max-w-xs space-y-3 pointer-events-none px-4">
            {toasts.map((toast) => (
                <ToastItem key={toast.id} toast={toast} onRemove={() => removeToast(toast.id)} />
            ))}
        </div>
    );
};

const ToastItem: React.FC<{ toast: any; onRemove: () => void }> = ({ toast, onRemove }) => {
    const getIcon = (type: ToastType) => {
        switch (type) {
            case 'success': return <CheckCircle2 size={18} className="text-green-500" />;
            case 'error': return <XCircle size={18} className="text-red-500" />;
            case 'warning': return <AlertTriangle size={18} className="text-orange-500" />;
            default: return <Info size={18} className="text-[#D4AF37]" />;
        }
    };

    const getBgColor = (type: ToastType) => {
        switch (type) {
            case 'success': return 'bg-green-500/10 border-green-500/20';
            case 'error': return 'bg-red-500/10 border-red-500/20';
            case 'warning': return 'bg-orange-500/10 border-orange-500/20';
            default: return 'bg-[#141414] border-white/5';
        }
    };

    return (
        <div
            className={`
        pointer-events-auto flex items-center gap-3 p-4 rounded-2xl border backdrop-blur-xl ios-shadow animate-in slide-in-from-top-4 duration-300
        ${getBgColor(toast.type)}
      `}
        >
            <div className="flex-shrink-0">
                {getIcon(toast.type)}
            </div>
            <p className="flex-1 text-sm font-medium text-white leading-tight">
                {toast.message}
            </p>
            <button
                onClick={onRemove}
                className="flex-shrink-0 text-neutral-500 hover:text-white transition-colors p-1"
            >
                <X size={14} />
            </button>
        </div>
    );
};
