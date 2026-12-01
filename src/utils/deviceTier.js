/**
 * Detects GPU / device capabilities and returns adaptive quality settings.
 */
export function detectDeviceTier() {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );

  // Check WebGL availability
  let webglSupported = false;
  let gpuRenderer = '';
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    if (gl) {
      webglSupported = true;
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        gpuRenderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '';
      }
    }
  } catch {
    webglSupported = false;
  }

  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 4;
  const weakGpuPattern = /SwiftShader|llvmpipe|Software|Mali-4|Mali-T|Adreno \(TM\) [1-4]|PowerVR/i;
  const isWeakGpu = weakGpuPattern.test(gpuRenderer);

  let tier = 'high';
  if (isWeakGpu || cores <= 2 || memory <= 2) {
    tier = 'low';
  } else if (isMobile || cores <= 4 || memory <= 4) {
    tier = 'mid';
  }

  const dpr = window.devicePixelRatio || 1;
  const maxPixelRatio =
    tier === 'low' ? Math.min(dpr, 1.15) : tier === 'mid' ? Math.min(dpr, 1.5) : Math.min(dpr, 2);

  return {
    webglSupported,
    tier,
    isMobile,
    reducedMotion,
    maxPixelRatio,
    enableBloom: tier !== 'low' && !reducedMotion,
    particleCount: tier === 'low' ? 60 : tier === 'mid' ? 160 : 300,
    shadowMapSize: tier === 'low' ? 512 : 1024
  };
}
