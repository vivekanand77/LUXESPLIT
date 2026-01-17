/**
 * VERIFICATION BANNER
 * 
 * Prompts anonymous users to verify their account.
 * Shows when user is anonymous and has active data (expenses, memberships).
 */

import React, { useState } from 'react';
import { useApp } from '../store';
import { Button } from './Button';
import { Shield, X, Loader2, Mail, Chrome } from 'lucide-react';

export const VerificationBanner: React.FC = () => {
  const { isAnonymous, upgradeAccount, isLoading, currentRoomMember } = useApp();
  const [showModal, setShowModal] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [emailMode, setEmailMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Don't show if not anonymous or dismissed
  if (!isAnonymous || dismissed) return null;

  // Show more urgently if user is OWNER
  const isTemporaryOwner = currentRoomMember?.role === 'OWNER' && isAnonymous;

  const handleGoogleUpgrade = async () => {
    setError(null);
    const result = await upgradeAccount('google');
    if (result.success) {
      setShowModal(false);
    } else {
      setError(result.error || 'Failed to upgrade account');
    }
  };

  const handleEmailUpgrade = async () => {
    if (!email || !password) {
      setError('Please enter email and password');
      return;
    }
    
    setError(null);
    const result = await upgradeAccount('email', email, password);
    if (result.success) {
      setShowModal(false);
    } else {
      setError(result.error || 'Failed to upgrade account');
    }
  };

  return (
    <>
      {/* Banner */}
      <div className={`mx-4 mb-4 p-4 rounded-xl border ${isTemporaryOwner 
        ? 'bg-orange-500/10 border-orange-500/30' 
        : 'bg-[#D4AF37]/10 border-[#D4AF37]/30'
      }`}>
        <div className="flex items-start gap-3">
          <Shield size={20} className={isTemporaryOwner ? 'text-orange-500' : 'text-[#D4AF37]'} />
          <div className="flex-1">
            <p className={`text-sm font-medium ${isTemporaryOwner ? 'text-orange-400' : 'text-[#D4AF37]'}`}>
              {isTemporaryOwner ? 'Temporary Owner' : 'Guest Account'}
            </p>
            <p className="text-xs text-neutral-400 mt-1">
              {isTemporaryOwner 
                ? 'Verify to retain ownership and execute settlements.'
                : 'Verify to unlock full access and protect your data.'
              }
            </p>
            <button 
              onClick={() => setShowModal(true)}
              className="mt-2 text-xs font-medium text-[#D4AF37] hover:underline"
            >
              Verify Account →
            </button>
          </div>
          <button 
            onClick={() => setDismissed(true)}
            className="text-neutral-600 hover:text-neutral-400"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#1a1a1a] rounded-2xl border border-white/10 max-w-sm w-full p-6 space-y-6">
            <div className="text-center">
              <div className="w-16 h-16 rounded-full bg-[#D4AF37]/10 flex items-center justify-center mx-auto mb-4">
                <Shield size={32} className="text-[#D4AF37]" />
              </div>
              <h2 className="text-xl font-bold text-white">Verify Your Account</h2>
              <p className="text-sm text-neutral-400 mt-2">
                Your data will be preserved. Choose a verification method.
              </p>
            </div>

            {error && (
              <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg">
                <p className="text-sm text-red-400">{error}</p>
              </div>
            )}

            {!emailMode ? (
              <div className="space-y-3">
                <button
                  onClick={handleGoogleUpgrade}
                  disabled={isLoading}
                  className="w-full flex items-center justify-center gap-3 p-4 bg-white text-black rounded-xl font-medium hover:bg-neutral-200 transition-colors disabled:opacity-50"
                >
                  {isLoading ? (
                    <Loader2 size={20} className="animate-spin" />
                  ) : (
                    <>
                      <Chrome size={20} />
                      Continue with Google
                    </>
                  )}
                </button>
                
                <button
                  onClick={() => setEmailMode(true)}
                  className="w-full flex items-center justify-center gap-3 p-4 bg-[#141414] text-white rounded-xl font-medium border border-white/10 hover:bg-[#1a1a1a] transition-colors"
                >
                  <Mail size={20} />
                  Continue with Email
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <input
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full p-4 bg-[#141414] border border-white/10 rounded-xl text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#D4AF37]/50"
                />
                <input
                  type="password"
                  placeholder="Password (min 6 characters)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-4 bg-[#141414] border border-white/10 rounded-xl text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#D4AF37]/50"
                />
                <Button onClick={handleEmailUpgrade} disabled={isLoading}>
                  {isLoading ? <Loader2 size={20} className="animate-spin" /> : 'Create Account'}
                </Button>
                <button
                  onClick={() => setEmailMode(false)}
                  className="w-full text-sm text-neutral-500 hover:text-neutral-300"
                >
                  ← Back to options
                </button>
              </div>
            )}

            <button
              onClick={() => setShowModal(false)}
              className="w-full text-sm text-neutral-600 hover:text-neutral-400"
            >
              Maybe later
            </button>
          </div>
        </div>
      )}
    </>
  );
};
