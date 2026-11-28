import React from 'react';

interface LtrTextProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
}

/**
 * Ensures currency amounts, SKUs, barcodes, phone numbers, and Serial/IMEI strings
 * strictly render left-to-right even when the workspace is in Arabic RTL mode.
 */
export const LtrText: React.FC<LtrTextProps> = ({ children, className = '', ...rest }) => (
  <span
    dir="ltr"
    className={`inline-block [unicode-bidi:isolate] ${className}`.trim()}
    {...rest}
  >
    {children}
  </span>
);
