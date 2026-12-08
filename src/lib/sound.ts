/** Looping alarm tone. Browsers only allow sound after a user gesture, so call unlock() from a tap. */

export type AlarmTone = "classic" | "bell" | "digital";

type AlarmSoundPreferences = {
  tone: AlarmTone;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
};

export class AlarmSound {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private vibe: number | null = null;
  private previewTimer: number | null = null;
  private preferences: AlarmSoundPreferences = {
    tone: "classic",
    soundEnabled: true,
    vibrationEnabled: true,
  };

  unlock() {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!this.ctx) this.ctx = new Ctx();
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  get unlocked() {
    return !!this.ctx && this.ctx.state === "running";
  }

  start(preferences?: Partial<AlarmSoundPreferences>) {
    if (this.previewTimer != null) window.clearTimeout(this.previewTimer);
    this.previewTimer = null;
    this.stop();
    this.preferences = { ...this.preferences, ...preferences };
    this.unlock();
    if (this.preferences.soundEnabled) {
      this.beep();
      this.timer = window.setInterval(() => this.beep(), 1400);
    }
    if (this.preferences.vibrationEnabled) {
      this.pulse();
      this.vibe = window.setInterval(() => this.pulse(), 1600);
    }
  }

  preview(tone: AlarmTone) {
    this.start({ tone, soundEnabled: true, vibrationEnabled: false });
    this.previewTimer = window.setTimeout(() => this.stop(), 1800);
  }

  stop() {
    if (this.timer != null) window.clearInterval(this.timer);
    if (this.vibe != null) window.clearInterval(this.vibe);
    if (this.previewTimer != null) window.clearTimeout(this.previewTimer);
    this.timer = null;
    this.vibe = null;
    this.previewTimer = null;
    navigator.vibrate?.(0);
  }

  private pulse() {
    navigator.vibrate?.([420, 160, 420, 160, 700]);
  }

  private beep() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const tone = this.preferences.tone;
    const frequencies = tone === "classic" ? [880, 1175] : tone === "bell" ? [784, 988, 1175] : [660, 990];
    const duration = tone === "bell" ? 0.32 : 0.22;
    const spacing = tone === "bell" ? 0.17 : 0.28;
    frequencies.forEach((frequency, index) => {
      const oscillator = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      oscillator.type = tone === "bell" ? "sine" : "square";
      oscillator.frequency.value = frequency;
      const start = now + index * spacing;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(this.ctx!.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    });
  }
}

export const smartDayAlarmSound = new AlarmSound();
