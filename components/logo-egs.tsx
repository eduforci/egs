// Logo EGS : monogramme crème dans un sceau vert et or (couleurs de l'application).
// Dessiné en SVG (aucune police nécessaire), net à toutes les tailles.
export default function LogoEgs({
  size = 40,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="EGS"
    >
      <circle cx="60" cy="60" r="58" fill="#0B3D2E" />
      <circle cx="60" cy="60" r="54" fill="none" stroke="#C9962B" strokeWidth="3" />
      <circle cx="60" cy="60" r="49" fill="none" stroke="#C9962B" strokeWidth="1" opacity="0.55" />
      <g fill="none" stroke="#F5EFE0" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M41 44H25V76H41M25 60H38" />
        <path d="M69.2 49.7A12 16 0 1 0 72 60H62" />
        <path d="M96 52C96 46 91 44 88 44C83 44 80 47 80 51C80 55 84 57 88 60C92 63 96 65 96 69C96 73 92 76 88 76C84 76 80 74 79 68" />
      </g>
      <path d="M40 86H80" stroke="#C9962B" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="60" cy="86" r="2.2" fill="#C9962B" />
    </svg>
  );
}
