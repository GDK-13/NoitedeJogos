"use client";

import { avatarColor, isImageAvatar } from "@/lib/arena/storage";
import { cn } from "@/lib/utils";

export function Avatar({
  avatar,
  name,
  size = 40,
  className,
  ring,
}: {
  avatar?: string | null;
  name: string;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  const resolved = avatar || "🦊";
  const style = {
    width: size,
    height: size,
    fontSize: Math.round(size * 0.5),
    backgroundColor: isImageAvatar(resolved) ? undefined : avatarColor(name + resolved),
  };
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full",
        ring && "ring-2 ring-arena-lime/70 ring-offset-2 ring-offset-background",
        className,
      )}
      style={style}
      title={name}
    >
      {isImageAvatar(resolved) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={resolved}
          alt={`Foto de ${name}`}
          width={size}
          height={size}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{resolved}</span>
      )}
    </span>
  );
}
