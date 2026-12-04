"use client";

import * as React from "react";
import { IconPackage } from "@tabler/icons-react";

type ImgProps = Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src" | "alt">;

interface SafeImageProps extends ImgProps {
  /** The picture's URL; a missing one shows the tile straight away. */
  src: string | null | undefined;
  alt: string;
  /** Classes of the tile that stands in for a missing or broken picture (it fills its parent). */
  tileClassName?: string;
  /** Size of the package icon in the tile. */
  iconClassName?: string;
}

/**
 * A picture that never shows the browser's broken image or its alt text: with no `src`, or when the file fails to load,
 * a neutral tile with a package icon takes its place. The tile is decorative; the surrounding link or heading names the product.
 */
export function SafeImage({ src, alt, tileClassName = "bg-emerald-50 text-emerald-300", iconClassName = "size-10", className, ...rest }: SafeImageProps) {
  const [failed, setFailed] = React.useState<string | null>(null);
  const img = React.useRef<HTMLImageElement>(null);
  const broken = !src || failed === src;

  // An error that fired before hydration never reached onError: check the finished image once mounted.
  React.useEffect(() => {
    const el = img.current;
    if (src && el?.complete && el.naturalWidth === 0) setFailed(src);
  }, [src]);

  if (broken) {
    return (
      <div aria-hidden="true" className={`flex size-full items-center justify-center ${tileClassName}`}>
        <IconPackage className={`${iconClassName} stroke-[1.5]`} />
      </div>
    );
  }
  return <img ref={img} src={src} alt={alt} className={className} onError={() => setFailed(src)} {...rest} />;
}
