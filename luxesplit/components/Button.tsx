
import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
  children: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({ variant = 'primary', children, className = "", ...props }) => {
  const variants = {
    primary: "bg-[#D4AF37] text-black font-semibold",
    secondary: "bg-white/5 text-white font-medium border border-white/10",
    ghost: "text-neutral-500 hover:text-white transition-colors"
  };

  return (
    <button 
      className={`w-full py-4 rounded-xl flex items-center justify-center transition-all active:scale-95 ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
