import Link from 'next/link';
import Image from 'next/image';

export function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-bold text-ink" aria-label="SolarOps">
      <Image src="/logo.svg" alt="" width={32} height={28} priority />
      <span className="text-lg">Solar<span className="text-brand">Ops</span></span>
    </Link>
  );
}
