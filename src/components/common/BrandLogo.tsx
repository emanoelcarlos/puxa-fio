interface BrandLogoProps {
  size?: number;
}

export function BrandLogo({ size = 32 }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="PuxaFio"
      className="shrink-0"
    >
      <rect x="2" y="2" width="44" height="44" rx="10" fill="#1E293B" />
      <path
        d="M16 35V18C16 14.6863 18.6863 12 22 12H29C32.3137 12 35 14.6863 35 18C35 21.3137 32.3137 24 29 24H21"
        stroke="#EA580C"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="35" r="3" fill="#FFFFFF" />
    </svg>
  );
}
