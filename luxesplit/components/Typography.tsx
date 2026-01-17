
import React from 'react';

export const Heading: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = "" }) => (
  <h1 className={`text-2xl font-semibold tracking-tight text-white ${className}`}>
    {children}
  </h1>
);

export const SubHeading: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = "" }) => (
  <h2 className={`text-sm font-medium tracking-wide text-neutral-500 uppercase ${className}`}>
    {children}
  </h2>
);

export const CurrencyText: React.FC<{ value: number; className?: string; hideSymbol?: boolean }> = ({ value, className = "", hideSymbol = false }) => {
  const isPositive = value >= 0;
  return (
    <span className={`font-bold tabular-nums ${isPositive ? 'text-[#D4AF37]' : 'text-white'} ${className}`}>
      {!hideSymbol && '₹'}{Math.abs(value).toLocaleString()}
    </span>
  );
};
