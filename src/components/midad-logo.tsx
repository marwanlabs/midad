export function MidadLogo({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      fill="none"
      className={className}
      aria-label="Midad"
    >
      <defs>
        <linearGradient
          id="midad-logo-bg"
          x1="36"
          y1="24"
          x2="476"
          y2="488"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#14192b" />
          <stop offset="52%" stopColor="#0d111d" />
          <stop offset="100%" stopColor="#070910" />
        </linearGradient>
        <linearGradient
          id="midad-logo-nib-l"
          x1="128"
          y1="116"
          x2="256"
          y2="392"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#e2e8f0" />
        </linearGradient>
        <linearGradient
          id="midad-logo-nib-r"
          x1="384"
          y1="116"
          x2="256"
          y2="392"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient
          id="midad-logo-gold"
          x1="256"
          y1="76"
          x2="256"
          y2="438"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#fcd34d" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>

      <rect width="512" height="512" rx="116" fill="url(#midad-logo-bg)" />
      <rect
        x="14"
        y="14"
        width="484"
        height="484"
        rx="104"
        stroke="#ffffff"
        strokeOpacity="0.09"
        strokeWidth="4"
      />
      <path
        d="M168 112C168 100.954 176.954 92 188 92H324C335.046 92 344 100.954 344 112V138C344 144.627 338.627 150 332 150H180C173.373 150 168 144.627 168 138V112Z"
        fill="url(#midad-logo-gold)"
      />
      <path
        d="M174 166H249V266C236 270 227 282 227 296C227 310 236 322 249 326V394L126 254C118 245 117 232 123 222L162 173C165 168.5 169 166 174 166Z"
        fill="url(#midad-logo-nib-l)"
      />
      <path
        d="M338 166H263V266C276 270 285 282 285 296C285 310 276 322 263 326V394L386 254C394 245 395 232 389 222L350 173C347 168.5 343 166 338 166Z"
        fill="url(#midad-logo-nib-r)"
      />
      <path
        d="M256 398C256 398 279 421 279 436C279 448.703 268.703 459 256 459C243.297 459 233 448.703 233 436C233 421 256 398 256 398Z"
        fill="url(#midad-logo-gold)"
      />
    </svg>
  );
}
