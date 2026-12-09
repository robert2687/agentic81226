export interface CompatibilityReport {
  browserName: string;
  crossOriginIsolated: boolean;
  sharedArrayBufferAvailable: boolean;
  webContainerSupported: boolean;
  criticalIssues: string[];
  warnings: string[];
}

export function detectCompatibility(): CompatibilityReport {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let browserName = 'Unknown Browser';
  if (ua.includes('Edg/')) {
    browserName = 'Microsoft Edge';
  } else if (ua.includes('Chrome/') && !ua.includes('Edg/')) {
    browserName = 'Google Chrome';
  } else if (ua.includes('Firefox/')) {
    browserName = 'Mozilla Firefox';
  } else if (ua.includes('Safari/') && !ua.includes('Chrome/')) {
    browserName = 'Apple Safari';
  }

  const crossOriginIsolated =
    typeof window !== 'undefined' ? Boolean(window.crossOriginIsolated) : false;
  const sharedArrayBufferAvailable = typeof SharedArrayBuffer !== 'undefined';

  const criticalIssues: string[] = [];
  const warnings: string[] = [];

  if (!crossOriginIsolated) {
    criticalIssues.push(
      'Cross-Origin Isolation (COOP: same-origin + COEP: require-corp) is inactive in this browsing context.'
    );
  }
  if (!sharedArrayBufferAvailable) {
    criticalIssues.push(
      'SharedArrayBuffer is disabled, which prevents native WebContainer Node.js booting.'
    );
  }

  if (browserName === 'Apple Safari') {
    warnings.push(
      'Safari enforces stricter COEP iframe isolation. Chromium-based browsers (Chrome or Edge) provide fullest WebContainer parity.'
    );
  }

  if (typeof window !== 'undefined' && window.self !== window.top && !crossOriginIsolated) {
    warnings.push(
      'App is embedded inside an outer host iframe without cross-origin isolation delegation; Sandboxed Runtime Mode is active automatically.'
    );
  }

  return {
    browserName,
    crossOriginIsolated,
    sharedArrayBufferAvailable,
    webContainerSupported: crossOriginIsolated && sharedArrayBufferAvailable,
    criticalIssues,
    warnings,
  };
}
