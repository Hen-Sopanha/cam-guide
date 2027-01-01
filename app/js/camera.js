// Opens the phone camera and keeps track of zoom, torch and front/back.
export const EV = 2.5; // stops of light at full brightness

export class Camera {
  constructor(video) { this.video = video; this.front = false; this.zoom = 1; this.stream = null; }
  get ready() { return !!this.stream && this.video.readyState >= 2 && this.video.videoWidth > 0; }
  get track() { return this.stream?.getVideoTracks()[0]; }

  async start(front = this.front) {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: window.isSecureContext ? 'NoSupport' : 'Insecure' });
    this.stop();
    const turn = this.turn = (this.turn || 0) + 1;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: front ? 'user' : 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } },
    });
    if (turn !== this.turn) { stream.getTracks().forEach(t => t.stop()); return; }
    this.stream = stream; this.front = front; this.zoom = 1;
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
  }
  stop() { this.turn = (this.turn || 0) + 1; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.video.srcObject = null; }

  // Brightness from -1 to 1. Uses the phone's own exposure when the browser allows it, which keeps more detail
  // than brightening the picture afterwards. Returns false when the picture has to be brightened instead.
  get hasExposure() { const c = this.track?.getCapabilities?.().exposureCompensation; return !this.noExposure && !!c && c.max > c.min; }
  async exposure(v) {
    this.wanted = v;
    if (this.sending) return;
    this.sending = true;
    try {
      while (this.hasExposure && this.wanted !== null) {
        const c = this.track.getCapabilities().exposureCompensation, ev = Math.max(c.min, Math.min(c.max, this.wanted * EV));
        this.wanted = null;
        await this.track.applyConstraints({ advanced: [{ exposureCompensation: ev }] });
      }
    } catch { this.noExposure = true; } finally { this.sending = false; }
  }

  get hasTorch() { return !!this.track?.getCapabilities?.().torch; }
  torch(on) { return this.track.applyConstraints({ advanced: [{ torch: on }] }); }
}

export const cameraHelp = e => ({
  NotAllowedError: 'Camera access is blocked. Allow the camera for this site in your browser settings, then tap Open camera.',
  NotFoundError: 'No camera was found on this device. You can still edit a photo you already have.',
  NotReadableError: 'Another app is using the camera. Close it, then tap Open camera.',
  Insecure: 'The camera only works on a secure address. Open this site with https:// at the start.',
  NoSupport: 'This browser cannot open the camera. Open the site in Safari or Chrome instead of inside another app.',
}[e.name] || 'The camera did not start. Close other apps that use it, then tap Open camera.');
