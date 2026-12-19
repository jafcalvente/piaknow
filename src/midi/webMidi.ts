import type { MidiDeviceInfo } from '../types/music';

export interface MidiMessageHandlers {
  onNoteOn?: (midi: number, velocity: number) => void;
  onNoteOff?: (midi: number) => void;
  onSustainChange?: (down: boolean) => void;
  onDevicesChange?: (devices: MidiDeviceInfo[], activeDeviceId: string | null) => void;
}

/**
 * Web MIDI API manager tailored for USB-MIDI pianos such as the Kawai KDP 120.
 * Gracefully degrades on browsers without Web MIDI support (e.g. Safari).
 */
export class WebMidiManager {
  private midiAccess: MIDIAccess | null = null;
  private activeInput: MIDIInput | null = null;
  private activeDeviceId: string | null = null;
  private handlers: MidiMessageHandlers = {};
  private supported = typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';

  isSupported(): boolean {
    return this.supported;
  }

  getActiveDeviceId(): string | null {
    return this.activeDeviceId;
  }

  setHandlers(handlers: MidiMessageHandlers): void {
    this.handlers = handlers;
  }

  getDevices(): MidiDeviceInfo[] {
    if (!this.midiAccess) return [];
    const devices: MidiDeviceInfo[] = [];
    this.midiAccess.inputs.forEach((input) => {
      const name = input.name || 'Dispositivo MIDI';
      devices.push({
        id: input.id,
        name,
        manufacturer: input.manufacturer || 'Desconocido',
        state: input.state === 'connected' ? 'connected' : 'disconnected',
        isKawai: /kawai|kdp/i.test(`${name} ${input.manufacturer ?? ''}`),
      });
    });
    // Sort Kawai devices first
    devices.sort((a, b) => Number(b.isKawai) - Number(a.isKawai));
    return devices;
  }

  async connect(): Promise<MidiDeviceInfo[]> {
    if (!this.supported) {
      throw new Error('Tu navegador no soporta Web MIDI API. Prueba con Chrome, Edge o Brave.');
    }

    if (!this.midiAccess) {
      this.midiAccess = await navigator.requestMIDIAccess({ sysex: false });
      this.midiAccess.onstatechange = () => {
        const devices = this.getDevices();
        if (this.activeDeviceId && !devices.some((d) => d.id === this.activeDeviceId && d.state === 'connected')) {
          this.selectDevice(null);
        } else if (!this.activeDeviceId) {
          const preferred = devices.find((d) => d.isKawai && d.state === 'connected') ?? devices.find((d) => d.state === 'connected');
          if (preferred) this.selectDevice(preferred.id);
        }
        this.handlers.onDevicesChange?.(devices, this.activeDeviceId);
      };
    }

    const devices = this.getDevices();
    if (!this.activeDeviceId) {
      const preferred =
        devices.find((d) => d.isKawai && d.state === 'connected') ??
        devices.find((d) => d.state === 'connected');
      if (preferred) {
        this.selectDevice(preferred.id);
      }
    }
    this.handlers.onDevicesChange?.(devices, this.activeDeviceId);
    return devices;
  }

  selectDevice(deviceId: string | null): void {
    if (this.activeInput) {
      this.activeInput.onmidimessage = null;
      this.activeInput = null;
    }
    this.activeDeviceId = deviceId;

    if (deviceId && this.midiAccess) {
      const input = this.midiAccess.inputs.get(deviceId) ?? null;
      if (input) {
        this.activeInput = input;
        input.onmidimessage = this.handleMidiMessage;
      }
    }
    this.handlers.onDevicesChange?.(this.getDevices(), this.activeDeviceId);
  }

  private handleMidiMessage = (event: MIDIMessageEvent): void => {
    const data = event.data;
    if (!data || data.length < 2) return;
    const status = data[0] & 0xf0;
    const data1 = data[1];
    const data2 = data.length > 2 ? data[2] : 0;

    if (status === 0x90) {
      if (data2 > 0) {
        this.handlers.onNoteOn?.(data1, data2);
      } else {
        this.handlers.onNoteOff?.(data1);
      }
    } else if (status === 0x80) {
      this.handlers.onNoteOff?.(data1);
    } else if (status === 0xb0 && data1 === 64) {
      this.handlers.onSustainChange?.(data2 >= 64);
    }
  };

  dispose(): void {
    if (this.activeInput) {
      this.activeInput.onmidimessage = null;
      this.activeInput = null;
    }
    if (this.midiAccess) {
      this.midiAccess.onstatechange = null;
    }
  }
}

export const webMidi = new WebMidiManager();
