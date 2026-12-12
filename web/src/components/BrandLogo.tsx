import Image from "next/image";

export function BrandMark({
  size = 44,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src="/entron-cards-mark.svg"
      alt="Entron Cards"
      width={size}
      height={size}
      className={className}
      priority
    />
  );
}

export function BrandWordmark({
  className = "",
  height = 36,
}: {
  className?: string;
  height?: number;
}) {
  return (
    <Image
      src="/entron-cards-logo.svg"
      alt="Entron Cards"
      width={Math.round(height * 820 / 220)}
      height={height}
      className={className}
      priority
    />
  );
}
