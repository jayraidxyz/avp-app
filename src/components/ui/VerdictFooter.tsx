import React from 'react';

export const VerdictFooter: React.FC<{ className?: string }> = ({ className = '' }) => (
  <footer className={`pt-4 border-t border-[#2A2A2A] text-center ${className}`}>
    <p className="text-xs font-mono-handle text-[#A3A3A3]">
      Research tool, not financial advice. Scans cannot guarantee a token is safe.
    </p>
  </footer>
);
