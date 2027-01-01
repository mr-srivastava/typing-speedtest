/** The Octane mark: a prompt on an octagon, for the eight carbons. Also in `app/favicon.ico`. */
export default function LogoMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden>
      <path d="M10 0H22L32 10V22L22 32H10L0 22V10Z" className="fill-primary" />
      <path d="M8 10l6 6-6 6" fill="none" stroke="#fff" strokeWidth="4" />
      <path d="M17 20h8v4h-8z" fill="#fff" />
    </svg>
  );
}
