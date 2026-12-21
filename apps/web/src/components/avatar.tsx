'use client';

import Link from 'next/link';
import { useMe } from '@/lib/use-me';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1
      ? `${parts[0]![0]}${parts[parts.length - 1]![0]}`
      : (parts[0]?.slice(0, 2) ?? '?');
  return letters.toUpperCase();
}

/** A person's photo, or their initials when they have none. */
export function Avatar({
  name,
  image,
  size = 36,
}: {
  name: string;
  image: string | null;
  size?: number;
}) {
  const style = { width: size, height: size };
  if (image) {
    return (
      // A data URL from the person's own upload; next/image adds nothing here.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={image}
        alt=""
        style={style}
        className="shrink-0 rounded-full object-cover ring-1 ring-line"
      />
    );
  }
  return (
    <span
      style={{ ...style, fontSize: size * 0.38 }}
      className="flex shrink-0 items-center justify-center rounded-full bg-brand/10 font-semibold text-brand ring-1 ring-brand/20"
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

/** The header's link to My profile, shown as the person's photo. */
export function ProfileLink() {
  const me = useMe();
  return (
    <Link
      href="/profile"
      aria-label="My profile"
      title="My profile"
      className="rounded-full p-0.5 hover:ring-2 hover:ring-brand/30"
    >
      <Avatar name={me?.user.name ?? ''} image={me?.user.image ?? null} />
    </Link>
  );
}
