import React, { useState, createContext, useContext, useCallback, ReactNode } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

// ============ TYPES ============

interface ConfirmationOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
  icon?: ReactNode;
}

interface ConfirmationState extends ConfirmationOptions {
  isOpen: boolean;
  resolve: ((confirmed: boolean) => void) | null;
}

interface ConfirmationContextType {
  confirm: (options: ConfirmationOptions) => Promise<boolean>;
  confirmDelete: (itemName: string) => Promise<boolean>;
}

// ============ CONTEXT ============

const ConfirmationContext = createContext<ConfirmationContextType | null>(null);

// ============ HOOK ============

export const useConfirmation = (): ConfirmationContextType => {
  const context = useContext(ConfirmationContext);
  if (!context) {
    throw new Error('useConfirmation must be used within a ConfirmationProvider');
  }
  return context;
};

// ============ PROVIDER ============

interface ConfirmationProviderProps {
  children: ReactNode;
}

export const ConfirmationProvider: React.FC<ConfirmationProviderProps> = ({ children }) => {
  const [state, setState] = useState<ConfirmationState>({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Confirm',
    cancelText: 'Cancel',
    variant: 'warning',
    resolve: null,
  });

  const confirm = useCallback((options: ConfirmationOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setState({
        isOpen: true,
        title: options.title,
        message: options.message,
        confirmText: options.confirmText || 'Confirm',
        cancelText: options.cancelText || 'Cancel',
        variant: options.variant || 'warning',
        icon: options.icon,
        resolve,
      });
    });
  }, []);

  const confirmDelete = useCallback((itemName: string): Promise<boolean> => {
    return confirm({
      title: 'Delete Confirmation',
      message: `Are you sure you want to delete "${itemName}"? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Keep',
      variant: 'danger',
      icon: <Trash2 size={24} />,
    });
  }, [confirm]);

  const handleConfirm = useCallback(() => {
    state.resolve?.(true);
    setState(prev => ({ ...prev, isOpen: false, resolve: null }));
  }, [state.resolve]);

  const handleCancel = useCallback(() => {
    state.resolve?.(false);
    setState(prev => ({ ...prev, isOpen: false, resolve: null }));
  }, [state.resolve]);

  const getVariantStyles = () => {
    switch (state.variant) {
      case 'danger':
        return {
          iconBg: 'bg-red-500/10',
          iconColor: 'text-red-500',
          confirmBg: 'bg-red-500 hover:bg-red-600',
          confirmText: 'text-white',
        };
      case 'warning':
        return {
          iconBg: 'bg-orange-500/10',
          iconColor: 'text-orange-500',
          confirmBg: 'bg-orange-500 hover:bg-orange-600',
          confirmText: 'text-white',
        };
      case 'info':
      default:
        return {
          iconBg: 'bg-[#D4AF37]/10',
          iconColor: 'text-[#D4AF37]',
          confirmBg: 'bg-[#D4AF37] hover:bg-[#C4A030]',
          confirmText: 'text-black',
        };
    }
  };

  const styles = getVariantStyles();

  return (
    <ConfirmationContext.Provider value={{ confirm, confirmDelete }}>
      {children}
      
      {/* Modal Overlay */}
      {state.isOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={handleCancel}
        >
          {/* Modal Content */}
          <div 
            className="w-full max-w-sm bg-[#0a0a0a] rounded-2xl border border-white/10 overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-6 text-center">
              {/* Icon */}
              <div className={`w-14 h-14 rounded-full ${styles.iconBg} flex items-center justify-center mx-auto mb-4`}>
                {state.icon || <AlertTriangle size={24} className={styles.iconColor} />}
              </div>
              
              {/* Title */}
              <h3 className="text-lg font-bold text-white mb-2">
                {state.title}
              </h3>
              
              {/* Message */}
              <p className="text-neutral-400 text-sm leading-relaxed">
                {state.message}
              </p>
            </div>
            
            {/* Actions */}
            <div className="flex gap-3 p-4 border-t border-white/5">
              <button
                onClick={handleCancel}
                className="flex-1 py-3 bg-white/5 hover:bg-white/10 rounded-xl text-white font-medium transition-colors"
              >
                {state.cancelText}
              </button>
              <button
                onClick={handleConfirm}
                className={`flex-1 py-3 ${styles.confirmBg} rounded-xl ${styles.confirmText} font-medium transition-colors`}
              >
                {state.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmationContext.Provider>
  );
};

// ============ STANDALONE DIALOG ============

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
  isLoading?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'warning',
  isLoading = false,
}) => {
  if (!isOpen) return null;

  const getVariantStyles = () => {
    switch (variant) {
      case 'danger':
        return {
          iconBg: 'bg-red-500/10',
          iconColor: 'text-red-500',
          confirmBg: 'bg-red-500 hover:bg-red-600 disabled:bg-red-500/50',
          confirmText: 'text-white',
        };
      case 'warning':
        return {
          iconBg: 'bg-orange-500/10',
          iconColor: 'text-orange-500',
          confirmBg: 'bg-orange-500 hover:bg-orange-600 disabled:bg-orange-500/50',
          confirmText: 'text-white',
        };
      case 'info':
      default:
        return {
          iconBg: 'bg-[#D4AF37]/10',
          iconColor: 'text-[#D4AF37]',
          confirmBg: 'bg-[#D4AF37] hover:bg-[#C4A030] disabled:bg-[#D4AF37]/50',
          confirmText: 'text-black',
        };
    }
  };

  const styles = getVariantStyles();

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-sm bg-[#0a0a0a] rounded-2xl border border-white/10 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-neutral-500 hover:text-white transition-colors"
        >
          <X size={20} />
        </button>

        {/* Content */}
        <div className="p-6 text-center">
          <div className={`w-14 h-14 rounded-full ${styles.iconBg} flex items-center justify-center mx-auto mb-4`}>
            <AlertTriangle size={24} className={styles.iconColor} />
          </div>
          
          <h3 className="text-lg font-bold text-white mb-2">{title}</h3>
          <p className="text-neutral-400 text-sm">{message}</p>
        </div>
        
        {/* Actions */}
        <div className="flex gap-3 p-4 border-t border-white/5">
          <button
            onClick={onClose}
            disabled={isLoading}
            className="flex-1 py-3 bg-white/5 hover:bg-white/10 disabled:opacity-50 rounded-xl text-white font-medium transition-colors"
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            disabled={isLoading}
            className={`flex-1 py-3 ${styles.confirmBg} rounded-xl ${styles.confirmText} font-medium transition-colors`}
          >
            {isLoading ? 'Processing...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmationProvider;
