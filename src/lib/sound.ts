/** Looping alarm tone. Browsers only allow sound after a user gesture, so call unlock() from a tap. */

export class AlarmSound {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private vibe: number | null = null;

  unlock() {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!this.ctx) this.ctx = new Ctx();
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  get unlocked() {
    return !!this.ctx && this.ctx.state === "running";
  }

  start() {
    this.stop();
    this.unlock();
    this.beep();
    this.timer = window.setInterval(() => this.beep(), 1400);
    this.pulse();
    this.vibe = window.setInterval(() => this.pulse(), 1600);
  }

  stop() {
    if (this.timer != null) window.clearInterval(this.timer);
    if (this.vibe != null) window.clearInterval(this.vibe);
    this.timer = null;
    this.vibe = null;
    navigator.vibrate?.(0);
  }

  private pulse() {
    navigator.vibrate?.([420, 160, 420, 160, 700]);
  }

  private beep() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    [880, 1175].forEach((freq, index) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = "square";
      osc.frequency.value = freq;
      const start = now + index * 0.28;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx!.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }
}

export const smartDayAlarmSound = new AlarmSound();
