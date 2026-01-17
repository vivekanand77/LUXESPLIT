/**
 * JOIN REQUESTS PANEL
 * 
 * Shows pending join requests for room owners.
 * Allows approve/reject actions.
 */

import React from 'react';
import { useApp } from '../store';
import { Button } from './Button';
import { UserPlus, Check, X, Clock, Loader2 } from 'lucide-react';

export const JoinRequestsPanel: React.FC = () => {
  const { 
    pendingJoinRequests, 
    approveJoinRequest, 
    rejectJoinRequest, 
    isLoading,
    canManageJoinRequests 
  } = useApp();

  const permission = canManageJoinRequests();
  
  // Don't show if no permission or no requests
  if (!permission.allowed || pendingJoinRequests.length === 0) return null;

  const formatTimeAgo = (date: Date) => {
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  const getTimeRemaining = (expiresAt: Date) => {
    const remaining = expiresAt.getTime() - Date.now();
    if (remaining <= 0) return 'Expired';
    const hours = Math.floor(remaining / (1000 * 60 * 60));
    if (hours > 0) return `${hours}h remaining`;
    const minutes = Math.floor(remaining / (1000 * 60));
    return `${minutes}m remaining`;
  };

  return (
    <div className="mx-4 mb-4 p-4 bg-[#141414] rounded-xl border border-white/5">
      <div className="flex items-center gap-2 mb-4">
        <UserPlus size={16} className="text-[#D4AF37]" />
        <span className="text-sm font-medium text-white">
          Pending Join Requests ({pendingJoinRequests.length})
        </span>
      </div>
      
      <div className="space-y-3">
        {pendingJoinRequests.map((request) => (
          <div 
            key={request.id}
            className="p-3 bg-white/5 rounded-lg flex items-center justify-between"
          >
            <div>
              <p className="text-sm font-medium text-white">{request.userName}</p>
              <div className="flex items-center gap-2 mt-1">
                <Clock size={12} className="text-neutral-500" />
                <span className="text-[10px] text-neutral-500">
                  {formatTimeAgo(request.requestedAt)} • {getTimeRemaining(request.expiresAt)}
                </span>
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={() => approveJoinRequest(request.id)}
                disabled={isLoading}
                className="p-2 bg-green-500/20 rounded-lg text-green-500 hover:bg-green-500/30 transition-colors disabled:opacity-50"
              >
                {isLoading ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              </button>
              <button
                onClick={() => rejectJoinRequest(request.id)}
                disabled={isLoading}
                className="p-2 bg-red-500/20 rounded-lg text-red-500 hover:bg-red-500/30 transition-colors disabled:opacity-50"
              >
                {isLoading ? <Loader2 size={16} className="animate-spin" /> : <X size={16} />}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
