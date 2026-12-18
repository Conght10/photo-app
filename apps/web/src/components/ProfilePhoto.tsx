'use client';

import { useState } from 'react';

type Props = {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
};

export function ProfilePhoto({ src, alt, width, height, className = '' }: Props) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`relative overflow-hidden bg-photoPlaceholder ${className}`}>
      {!failed ? (
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : null}
    </div>
  );
}
