import React from 'react';

interface CircularFlagProps {
  code: string;
  name?: string;
  size?: number;
  className?: string;
}

export const CircularFlag: React.FC<CircularFlagProps> = ({
  code,
  name = '',
  size = 36,
  className = '',
}) => {
  const c = (code || 'UN').toUpperCase();

  const renderSvgContent = () => {
    switch (c) {
      case 'FR':
        return (
          <>
            <rect x="0" y="0" width="12" height="36" fill="#0055A4" />
            <rect x="12" y="0" width="12" height="36" fill="#FFFFFF" />
            <rect x="24" y="0" width="12" height="36" fill="#EF4135" />
          </>
        );
      case 'IT':
        return (
          <>
            <rect x="0" y="0" width="12" height="36" fill="#009246" />
            <rect x="12" y="0" width="12" height="36" fill="#FFFFFF" />
            <rect x="24" y="0" width="12" height="36" fill="#CE2B37" />
          </>
        );
      case 'BE':
        return (
          <>
            <rect x="0" y="0" width="12" height="36" fill="#111827" />
            <rect x="12" y="0" width="12" height="36" fill="#FAE042" />
            <rect x="24" y="0" width="12" height="36" fill="#ED2939" />
          </>
        );
      case 'CI':
        return (
          <>
            <rect x="0" y="0" width="12" height="36" fill="#F77F00" />
            <rect x="12" y="0" width="12" height="36" fill="#FFFFFF" />
            <rect x="24" y="0" width="12" height="36" fill="#009E60" />
          </>
        );
      case 'NG':
        return (
          <>
            <rect x="0" y="0" width="12" height="36" fill="#008751" />
            <rect x="12" y="0" width="12" height="36" fill="#FFFFFF" />
            <rect x="24" y="0" width="12" height="36" fill="#008751" />
          </>
        );
      case 'CM':
        return (
          <>
            <rect x="0" y="0" width="12" height="36" fill="#007A5E" />
            <rect x="12" y="0" width="12" height="36" fill="#CE1126" />
            <rect x="24" y="0" width="12" height="36" fill="#FCD116" />
            <circle cx="18" cy="18" r="3.4" fill="#FCD116" />
          </>
        );
      case 'SN':
        return (
          <>
            <rect x="0" y="0" width="12" height="36" fill="#00853F" />
            <rect x="12" y="0" width="12" height="36" fill="#FDEF42" />
            <rect x="24" y="0" width="12" height="36" fill="#E31B23" />
            <circle cx="18" cy="18" r="3.4" fill="#00853F" />
          </>
        );
      case 'DE':
        return (
          <>
            <rect x="0" y="0" width="36" height="12" fill="#111827" />
            <rect x="0" y="12" width="36" height="12" fill="#DD0000" />
            <rect x="0" y="24" width="36" height="12" fill="#FFCE00" />
          </>
        );
      case 'ES':
        return (
          <>
            <rect x="0" y="0" width="36" height="9" fill="#AA151B" />
            <rect x="0" y="9" width="36" height="18" fill="#F1BF00" />
            <rect x="0" y="27" width="36" height="9" fill="#AA151B" />
            <circle cx="12" cy="18" r="3.5" fill="#AA151B" />
          </>
        );
      case 'NL':
        return (
          <>
            <rect x="0" y="0" width="36" height="12" fill="#AE1C28" />
            <rect x="0" y="12" width="36" height="12" fill="#FFFFFF" />
            <rect x="0" y="24" width="36" height="12" fill="#21468B" />
          </>
        );
      case 'AT':
        return (
          <>
            <rect x="0" y="0" width="36" height="12" fill="#ED2939" />
            <rect x="0" y="12" width="36" height="12" fill="#FFFFFF" />
            <rect x="0" y="24" width="36" height="12" fill="#ED2939" />
          </>
        );
      case 'EG':
        return (
          <>
            <rect x="0" y="0" width="36" height="12" fill="#CE1126" />
            <rect x="0" y="12" width="36" height="12" fill="#FFFFFF" />
            <rect x="0" y="24" width="36" height="12" fill="#111827" />
            <circle cx="18" cy="18" r="2.8" fill="#C09300" />
          </>
        );
      case 'GH':
        return (
          <>
            <rect x="0" y="0" width="36" height="12" fill="#CF0921" />
            <rect x="0" y="12" width="36" height="12" fill="#FCD20F" />
            <rect x="0" y="24" width="36" height="12" fill="#006B3F" />
            <circle cx="18" cy="18" r="3" fill="#111827" />
          </>
        );
      case 'KE':
        return (
          <>
            <rect x="0" y="0" width="36" height="10" fill="#111827" />
            <rect x="0" y="10" width="36" height="2.5" fill="#FFFFFF" />
            <rect x="0" y="12.5" width="36" height="11" fill="#BB0000" />
            <rect x="0" y="23.5" width="36" height="2.5" fill="#FFFFFF" />
            <rect x="0" y="26" width="36" height="10" fill="#006600" />
            <ellipse cx="18" cy="18" rx="3.2" ry="6" fill="#FFFFFF" />
          </>
        );
      case 'UG':
        return (
          <>
            <rect x="0" y="0" width="36" height="6" fill="#111827" />
            <rect x="0" y="6" width="36" height="6" fill="#FCDC04" />
            <rect x="0" y="12" width="36" height="6" fill="#D90000" />
            <rect x="0" y="18" width="36" height="6" fill="#111827" />
            <rect x="0" y="24" width="36" height="6" fill="#FCDC04" />
            <rect x="0" y="30" width="36" height="6" fill="#D90000" />
            <circle cx="18" cy="18" r="4.8" fill="#FFFFFF" />
          </>
        );
      case 'ZW':
        return (
          <>
            <rect x="0" y="0" width="36" height="6" fill="#006400" />
            <rect x="0" y="6" width="36" height="6" fill="#FFD200" />
            <rect x="0" y="12" width="36" height="6" fill="#D40000" />
            <rect x="0" y="18" width="36" height="6" fill="#111827" />
            <rect x="0" y="24" width="36" height="6" fill="#D40000" />
            <rect x="0" y="30" width="36" height="6" fill="#006400" />
            <polygon points="0,0 16,18 0,36" fill="#FFFFFF" />
          </>
        );
      case 'GB-ENG':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#FFFFFF" />
            <rect x="14.5" y="0" width="7" height="36" fill="#CE1124" />
            <rect x="0" y="14.5" width="36" height="7" fill="#CE1124" />
          </>
        );
      case 'GB-SCT':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#005EB8" />
            <line x1="0" y1="0" x2="36" y2="36" stroke="#FFFFFF" strokeWidth="6" />
            <line x1="36" y1="0" x2="0" y2="36" stroke="#FFFFFF" strokeWidth="6" />
          </>
        );
      case 'CH':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#D52B1E" />
            <rect x="15" y="8" width="6" height="20" fill="#FFFFFF" />
            <rect x="8" y="15" width="20" height="6" fill="#FFFFFF" />
          </>
        );
      case 'PT':
        return (
          <>
            <rect x="0" y="0" width="14" height="36" fill="#006600" />
            <rect x="14" y="0" width="22" height="36" fill="#FF0000" />
            <circle cx="14" cy="18" r="5" fill="#FFCC00" />
          </>
        );
      case 'GR':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#0D5EAF" />
            <rect x="0" y="6" width="36" height="4" fill="#FFFFFF" />
            <rect x="0" y="14" width="36" height="4" fill="#FFFFFF" />
            <rect x="0" y="22" width="36" height="4" fill="#FFFFFF" />
            <rect x="0" y="30" width="36" height="4" fill="#FFFFFF" />
            <rect x="0" y="0" width="16" height="16" fill="#0D5EAF" />
            <rect x="6.5" y="0" width="3" height="16" fill="#FFFFFF" />
            <rect x="0" y="6.5" width="16" height="3" fill="#FFFFFF" />
          </>
        );
      case 'TR':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#E30A17" />
            <circle cx="15" cy="18" r="7" fill="#FFFFFF" />
            <circle cx="17" cy="18" r="5.5" fill="#E30A17" />
            <circle cx="23.5" cy="18" r="2.2" fill="#FFFFFF" />
          </>
        );
      case 'DZ':
        return (
          <>
            <rect x="0" y="0" width="18" height="36" fill="#006233" />
            <rect x="18" y="0" width="18" height="36" fill="#FFFFFF" />
            <circle cx="18" cy="18" r="6.5" fill="#D21034" />
            <circle cx="20" cy="18" r="5" fill="#FFFFFF" />
          </>
        );
      case 'MA':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#C1272D" />
            <polygon
              points="18,10 20.5,16.5 27,16.5 21.8,20.5 23.8,27 18,23 12.2,27 14.2,20.5 9,16.5 15.5,16.5"
              fill="none"
              stroke="#006233"
              strokeWidth="2"
            />
          </>
        );
      case 'TN':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#E70013" />
            <circle cx="18" cy="18" r="8" fill="#FFFFFF" />
            <circle cx="18.5" cy="18" r="5.2" fill="#E70013" />
            <circle cx="20.2" cy="18" r="4.2" fill="#FFFFFF" />
          </>
        );
      case 'ZA':
        return (
          <>
            <rect x="0" y="0" width="36" height="14" fill="#E03C31" />
            <rect x="0" y="22" width="36" height="14" fill="#001489" />
            <rect x="0" y="14" width="36" height="8" fill="#FFFFFF" />
            <polygon points="0,0 18,18 0,36" fill="#111827" />
            <polyline points="0,3 15,18 36,18" fill="none" stroke="#007749" strokeWidth="5.5" />
            <polyline points="0,33 15,18" fill="none" stroke="#007749" strokeWidth="5.5" />
          </>
        );
      case 'BR':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#009C3B" />
            <polygon points="18,5 31,18 18,31 5,18" fill="#FFDF00" />
            <circle cx="18" cy="18" r="6" fill="#002776" />
          </>
        );
      case 'AR':
        return (
          <>
            <rect x="0" y="0" width="36" height="12" fill="#74ACDF" />
            <rect x="0" y="12" width="36" height="12" fill="#FFFFFF" />
            <rect x="0" y="24" width="36" height="12" fill="#74ACDF" />
            <circle cx="18" cy="18" r="3.5" fill="#F6B40E" />
          </>
        );
      case 'US':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#B22234" />
            <rect x="0" y="5" width="36" height="4" fill="#FFFFFF" />
            <rect x="0" y="13" width="36" height="4" fill="#FFFFFF" />
            <rect x="0" y="21" width="36" height="4" fill="#FFFFFF" />
            <rect x="0" y="29" width="36" height="4" fill="#FFFFFF" />
            <rect x="0" y="0" width="18" height="18" fill="#3C3B6E" />
          </>
        );
      case 'MX':
        return (
          <>
            <rect x="0" y="0" width="12" height="36" fill="#006847" />
            <rect x="12" y="0" width="12" height="36" fill="#FFFFFF" />
            <rect x="24" y="0" width="12" height="36" fill="#CE1126" />
            <circle cx="18" cy="18" r="3.2" fill="#7C5329" />
          </>
        );
      case 'SA':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#006C35" />
            <rect x="9" y="14" width="18" height="3" rx="1.5" fill="#FFFFFF" />
            <rect x="11" y="21" width="14" height="2" rx="1" fill="#FFFFFF" />
          </>
        );
      case 'JP':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#FFFFFF" />
            <circle cx="18" cy="18" r="8" fill="#BC002D" />
          </>
        );
      case 'AU':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#00008B" />
            <rect x="0" y="0" width="18" height="16" fill="#012169" />
            <rect x="7" y="0" width="4" height="16" fill="#FFFFFF" />
            <rect x="0" y="6" width="18" height="4" fill="#FFFFFF" />
            <rect x="8" y="0" width="2" height="16" fill="#C8102E" />
            <rect x="0" y="7" width="18" height="2" fill="#C8102E" />
            <circle cx="27" cy="12" r="2" fill="#FFFFFF" />
            <circle cx="24" cy="24" r="2.2" fill="#FFFFFF" />
          </>
        );
      case 'CAF':
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#047857" />
            <circle cx="18" cy="18" r="10" fill="none" stroke="#FCD34D" strokeWidth="2.2" />
            <path d="M15 11 L22 14 L20 22 L16 26 L13 18 Z" fill="#FCD34D" />
          </>
        );
      default:
        // Compétitions Internationales (UN)
        return (
          <>
            <rect x="0" y="0" width="36" height="36" fill="#1D4ED8" />
            <circle cx="18" cy="18" r="10.5" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
            <ellipse cx="18" cy="18" rx="5" ry="10.5" fill="none" stroke="#FFFFFF" strokeWidth="1.4" />
            <line x1="7.5" y1="18" x2="28.5" y2="18" stroke="#FFFFFF" strokeWidth="1.4" />
            <line x1="9.5" y1="13" x2="26.5" y2="13" stroke="#FFFFFF" strokeWidth="1.2" />
            <line x1="9.5" y1="23" x2="26.5" y2="23" stroke="#FFFFFF" strokeWidth="1.2" />
          </>
        );
    }
  };

  return (
    <span
      title={name}
      className={`inline-flex items-center justify-center rounded-full overflow-hidden border border-slate-200 shadow-xs shrink-0 bg-slate-100 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 36 36"
        className="w-full h-full block"
        aria-hidden="true"
      >
        {renderSvgContent()}
      </svg>
    </span>
  );
};
